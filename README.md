# PenServer TV

A save-game server that runs on a Samsung Tizen TV and keeps everything on a USB drive.

## Features
- One account per user, authenticated by a bearer token (only its hash is stored)
- Versioned binary saves, per emulator and game or per file path
- The last 10 versions are kept; uploading unchanged content creates no new version
- TV screen with saves, storage, hardware, live CPU and memory monitor, and a server on/off button
- Everything runs on the TV: other devices only consume the API

## Architecture

PenServer TV 1.1.0 turns a Samsung Tizen TV into a small save server on your home network.

### Overview

```mermaid
flowchart LR
    subgraph clients["Home network clients"]
        other["Any HTTP client"]
        aurora["Aurora launcher (planned)"]
    end
    subgraph tv["Samsung TV"]
        screen["Screen app<br/>tv/index.html + tv/js"]
        service["Background service<br/>tv/service/service.js<br/>HTTP port 8099"]
        usb[("USB drive<br/>index.json, index.bak<br/>save-*.bin")]
    end
    remote["TV remote"] --> screen
    screen -->|starts| service
    screen -->|reads the index only| usb
    service -->|reads and writes| usb
    other -->|HTTP| service
    aurora -.->|HTTP| service
```

The screen app reads the index straight from the USB drive. It calls the service only to turn the API on and off.

### Server layers

The server source is in `src/service`. `npm run build` bundles it into the single file `tv/service/service.js`, because Tizen 9 only runs single-file services.

```mermaid
flowchart TD
    service["service.js<br/>TV entry point"] --> app["app.js<br/>wires everything"]
    app --> server["http/server.js<br/>routes and authentication"]
    server --> io["http/io.js<br/>streaming and size limit"]
    server --> users["domain/users.js"]
    server --> saves["domain/saves.js<br/>/saves"]
    server --> files["domain/files.js<br/>/arquivos"]
    saves --> versions["domain/versions.js<br/>versions, deduplication, retention"]
    files --> versions
    users --> index["storage/index-store.js"]
    versions --> index
    index --> tvdisk["storage/tv-disk.js<br/>Tizen filesystem"]
    versions --> tvdisk
```

Only `storage/tv-disk.js` touches the Tizen filesystem.

| Module | Responsibility |
|---|---|
| `http/server.js` | Routes, admin key and user token checks, error to status mapping |
| `http/io.js` | Receives the upload and sends downloads in 256 KB blocks, enforces the 128 MB limit |
| `domain/users.js` | Creates users; keeps only the SHA-256 of each token |
| `domain/saves.js` | One save per emulator and game |
| `domain/files.js` | Files addressed by relative path, with modification time |
| `domain/validation.js` | Name and path rules |
| `domain/versions.js` | Writes versions, skips repeated content, keeps the last 10 |
| `storage/index-store.js` | In-memory index, written to two copies |

### Creating a user

```mermaid
sequenceDiagram
    actor Admin
    participant API as http/server.js
    participant Users as domain/users.js
    participant USB as USB drive
    Admin->>API: POST /usuarios with the admin key
    API->>Users: criar(nome)
    Users->>Users: generate token, hash it
    Users->>USB: save index.json and index.bak
    API-->>Admin: 201 with user name and token
```

The token is shown only once. Store it in the client.

### Uploading a file

```mermaid
sequenceDiagram
    participant C as Client
    participant API as http/server.js
    participant V as domain/versions.js
    participant USB as USB drive
    C->>API: PUT /arquivos?caminho=...&modificado=...
    API->>API: authenticate token, validate path
    loop each block
        API->>V: escrever(block)
        V->>USB: append to save-version.bin
        V->>V: update SHA-256
    end
    API->>V: concluir()
    alt same content as the current version
        V->>USB: delete the new file
        V->>USB: save index only if modificado changed
        API-->>C: 200 with the existing version
    else new content
        V->>USB: save index.json and index.bak
        V->>USB: delete versions beyond the last 10
        API-->>C: 201 with the new version
    end
```

An interrupted or oversized upload deletes its partial file.

### Data on the USB drive

```mermaid
erDiagram
    USER ||--o{ SAVE : owns
    USER ||--o{ FILE : owns
    SAVE ||--|{ VERSION : "keeps up to 10"
    FILE ||--|{ VERSION : "keeps up to 10"
    USER {
        string name
        string tokenHash
    }
    SAVE {
        string emulator
        string game
    }
    FILE {
        string path
    }
    VERSION {
        string versao
        int tamanho
        string sha256
        int modificado "files only"
    }
```

`index.json` holds `usuarios`, `saves` and `arquivos`. Each version's content is a flat `save-<versao>.bin` file, so client paths are never used as file names on the drive.

`index.json` is written first and `index.bak` second. If one is unreadable the other is used; if both are, the server refuses to start instead of starting empty.

### Status codes

| Code | Meaning |
|---|---|
| 200 | Read succeeded, or unchanged content |
| 201 | User or version created |
| 400 | Invalid name, path, JSON or empty file |
| 401 | Admin key or token missing or wrong (`WWW-Authenticate: Bearer`) |
| 404 | Unknown route, file or version |
| 405 | Method not allowed (`Allow` lists the accepted ones) |
| 409 | User already exists |
| 413 | Upload larger than the limit |
| 500 | Storage failure |
| 503 | Server turned off or busy (`Retry-After`), `CHAVE_ADMIN` still has its default value, or the drive is unavailable |

Every error has the body `{"erro": "message"}`; the messages are in Portuguese.

### Capacity

Measured on a QN43QEF1AGXZD (Tizen 10) over the home network, with `node scripts/load-test.js TV_IP`:

| Test | Result |
|---|---|
| Status requests sent at once: 100, 500, 1,000, 2,000 | all answered, 2,000 in 1.7 s |
| Status requests sent at once: 5,000 | the service crashed and needed a TV restart |
| Sustained status requests, 100 in parallel | about 3,500 per second, no failures |
| Upload, 1 to 128 MB | 1.1 to 2.2 MB/s, content intact |
| Download, 1 to 128 MB | 2.1 to 4.3 MB/s |
| 1 MB downloads, 1 to 10 in parallel | about 4 per second in total, no failures |

Status requests do not touch the USB drive, so they show the best case. Since that crash the service accepts at most **2,000 simultaneous connections**: above that it answers `503`, and beyond 2,200 the connection is dropped. That limit was set from status requests: thousands of simultaneous transfers were not measured.

Run the script with `--arquivos <installed service.js>` to also test transfers. It creates a user and about 189 MB of files on the drive, which the API cannot delete.

### Limits and known risks


- Plain HTTP: use it only on your home network.
- Without a USB drive the API answers `503` and looks for one again on each request.
- The service keeps running after the app is closed, and reinstalling does not replace it: unplug the TV after an update.
- After a TV restart, open the app once to start the server.
- The **Desligar servidor** button on the TV screen (press up to reach it, then **OK**) makes the API answer `503` until it is turned on again. Only the app on the TV can do this.
- The whole index is rewritten on each new version, so uploads get slower as the number of files grows.
- The TV screen has no password.

### Planned: Aurora integration

Not implemented yet. Aurora would gain a PenServer destination next to its cloud folder.

```mermaid
flowchart LR
    emu[("Emulator save folders")] <--> aurora["Aurora"]
    aurora <--> cloud["OneDrive or Dropbox folder<br/>(today)"]
    aurora <-.->|"/arquivos"| pen["PenServer TV<br/>(planned)"]
```

## API
| Method | Route | Auth |
|---|---|---|
| POST | `/usuarios` with `{"nome":"ana"}` | admin key |
| PUT | `/saves/{emulator}/{game}` (binary body) | user token |
| GET | `/saves/{emulator}/{game}` | user token |
| GET | `/saves/{emulator}/{game}/{version}` | user token |
| GET | `/arquivos` (current version of every file) | user token |
| PUT | `/arquivos?caminho={path}&modificado={ms}` (binary body) | user token |
| GET | `/arquivos?caminho={path}` (add `&versao={version}` for an older one) | user token |
| GET | `/arquivos/versoes?caminho={path}` | user token |

Names must match `^[a-z0-9-]{1,80}$`. Maximum upload size: 128 MB.

`path` is percent-encoded and relative, such as `Game Boy/Zelda/mgba/Zelda.sav`: up to 512 characters, `/` as separator, no `.` or `..` segments and none of `\ : * ? " < > |`. `modificado` is the file's modification time in milliseconds (default: now). A new version returns 201; unchanged content returns 200.

### OpenAPI contract

The full contract in OpenAPI 3 (Swagger). GitHub does not render Swagger UI, so to try it paste the block into [Swagger Editor](https://editor.swagger.io).

```yaml
openapi: 3.0.3
info:
  title: PenServer TV
  version: 1.1.0
  description: Save server running on a Samsung TV. Plain HTTP, for home networks only.
servers:
  - url: http://{host}:8099
    variables:
      host:
        default: 192.168.0.10
        description: IP address shown on the TV screen
security:
  - userToken: []
tags:
  - name: users
  - name: saves
  - name: files

paths:
  /usuarios:
    post:
      tags: [users]
      summary: Create a user
      security:
        - adminKey: []
      requestBody:
        required: true
        description: JSON, up to 4 KB.
        content:
          application/json:
            schema:
              type: object
              required: [nome]
              properties:
                nome: { $ref: '#/components/schemas/Name' }
            example: { nome: ana }
      responses:
        '201':
          description: User created. The token is shown only once.
          content:
            application/json:
              schema:
                type: object
                properties:
                  usuario: { type: string, example: ana }
                  token: { type: string, pattern: '^[0-9a-f]{48}$' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '409': { $ref: '#/components/responses/Conflict' }
        '413': { $ref: '#/components/responses/TooLarge' }
        '500': { $ref: '#/components/responses/StorageFailure' }
        '503': { $ref: '#/components/responses/NotConfigured' }

  /saves/{emulator}/{game}:
    parameters:
      - $ref: '#/components/parameters/Emulator'
      - $ref: '#/components/parameters/Game'
    get:
      tags: [saves]
      summary: List the versions of a save, newest first
      responses:
        '200':
          description: Empty list when there is no save yet.
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Version' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '503': { $ref: '#/components/responses/NotConfigured' }
    put:
      tags: [saves]
      summary: Upload a new version of a save
      requestBody: { $ref: '#/components/requestBodies/Binary' }
      responses:
        '200':
          description: Same content as the current version; nothing new was stored.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Version' }
        '201':
          description: New version stored.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Version' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '413': { $ref: '#/components/responses/TooLarge' }
        '500': { $ref: '#/components/responses/StorageFailure' }
        '503': { $ref: '#/components/responses/NotConfigured' }

  /saves/{emulator}/{game}/{version}:
    parameters:
      - $ref: '#/components/parameters/Emulator'
      - $ref: '#/components/parameters/Game'
      - name: version
        in: path
        required: true
        schema: { type: string }
    get:
      tags: [saves]
      summary: Download one version of a save
      responses:
        '200': { $ref: '#/components/responses/Binary' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '404': { $ref: '#/components/responses/NotFound' }
        '500': { $ref: '#/components/responses/StorageFailure' }
        '503': { $ref: '#/components/responses/NotConfigured' }

  /arquivos:
    get:
      tags: [files]
      summary: List all files, or download one
      description: Without `caminho` returns the current version of every file. With it, returns the content.
      parameters:
        - name: caminho
          in: query
          required: false
          schema: { $ref: '#/components/schemas/Path' }
        - name: versao
          in: query
          required: false
          description: Older version to download. Only used with `caminho`.
          schema: { type: string }
      responses:
        '200':
          description: The file list (JSON) or the file content (binary).
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/FileEntry' }
            application/octet-stream:
              schema: { type: string, format: binary }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '404': { $ref: '#/components/responses/NotFound' }
        '500': { $ref: '#/components/responses/StorageFailure' }
        '503': { $ref: '#/components/responses/NotConfigured' }
    put:
      tags: [files]
      summary: Upload a new version of a file
      parameters:
        - $ref: '#/components/parameters/Path'
        - name: modificado
          in: query
          required: false
          description: Modification time on the client, in milliseconds. Defaults to the server time.
          schema: { type: integer, format: int64, minimum: 0 }
      requestBody: { $ref: '#/components/requestBodies/Binary' }
      responses:
        '200':
          description: Same content as the current version; only `modificado` is updated.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/FileVersion' }
        '201':
          description: New version stored.
          content:
            application/json:
              schema: { $ref: '#/components/schemas/FileVersion' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '413': { $ref: '#/components/responses/TooLarge' }
        '500': { $ref: '#/components/responses/StorageFailure' }
        '503': { $ref: '#/components/responses/NotConfigured' }

  /arquivos/versoes:
    get:
      tags: [files]
      summary: List the versions of a file, newest first
      parameters:
        - $ref: '#/components/parameters/Path'
      responses:
        '200':
          description: Versions of the file.
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/FileVersion' }
        '400': { $ref: '#/components/responses/BadRequest' }
        '401': { $ref: '#/components/responses/Unauthorized' }
        '404': { $ref: '#/components/responses/NotFound' }
        '503': { $ref: '#/components/responses/NotConfigured' }

components:
  securitySchemes:
    adminKey:
      type: http
      scheme: bearer
      description: The CHAVE_ADMIN value set in service.js
    userToken:
      type: http
      scheme: bearer
      description: Token returned when the user was created

  parameters:
    Emulator:
      name: emulator
      in: path
      required: true
      schema: { $ref: '#/components/schemas/Name' }
    Game:
      name: game
      in: path
      required: true
      schema: { $ref: '#/components/schemas/Name' }
    Path:
      name: caminho
      in: query
      required: true
      schema: { $ref: '#/components/schemas/Path' }

  requestBodies:
    Binary:
      required: true
      description: Raw file content, 1 byte to 128 MB.
      content:
        application/octet-stream:
          schema: { type: string, format: binary }

  schemas:
    Name:
      type: string
      pattern: '^[a-z0-9-]{1,80}$'
    Path:
      type: string
      maxLength: 512
      description: 'Relative path with "/" separators, without "." or ".." segments and none of \ : * ? " < > |'
      example: Game Boy/Zelda/mgba/Zelda.sav
    Version:
      type: object
      properties:
        versao: { type: string, example: 1798340000000-1a2b3c4d }
        tamanho: { type: integer, description: Size in bytes }
        sha256: { type: string, pattern: '^[0-9a-f]{64}$' }
    FileVersion:
      allOf:
        - $ref: '#/components/schemas/Version'
        - type: object
          properties:
            modificado: { type: integer, format: int64 }
    FileEntry:
      allOf:
        - $ref: '#/components/schemas/FileVersion'
        - type: object
          properties:
            caminho: { $ref: '#/components/schemas/Path' }
    Error:
      type: object
      properties:
        erro: { type: string, description: Message in Portuguese }

  responses:
    Binary:
      description: File content.
      content:
        application/octet-stream:
          schema: { type: string, format: binary }
    BadRequest:
      description: Invalid name, path, JSON or timestamp, or empty file.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    Unauthorized:
      description: Admin key or token missing or wrong.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    NotFound:
      description: File or version not found.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    Conflict:
      description: User already exists.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    TooLarge:
      description: Body larger than the limit.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    StorageFailure:
      description: The USB drive could not be read or written.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
    NotConfigured:
      description: Server turned off or busy, CHAVE_ADMIN still has its default value, or the USB drive is unavailable.
      content:
        application/json:
          schema: { $ref: '#/components/schemas/Error' }
```

## Installing on the TV

The server runs only on the TV. A computer is needed just to install or update the app, because Samsung TVs do not install apps from a USB drive.

> Tested from Windows on a QN43QEF1AGXZD (Tizen 10). Menu names may vary between versions.

```mermaid
flowchart TD
    a["1. Download Tizen Studio"] --> b["2. Install it with the TV extensions"]
    b --> c["3. Enable Developer Mode on the TV"]
    c --> d["4. Connect the PC to the TV"]
    d --> e["5. Create a Samsung certificate"]
    e --> f["6. Set your admin key in a copy of tv/"]
    f --> g["7. Build, sign and install"]
    g --> h{"8. Does the API answer?"}
    h -->|401| i["Create a user and test an upload"]
    h -->|503| f
    h -->|no answer| j["See Troubleshooting"]
```

### You need

- A Samsung Tizen TV and a Windows PC (64-bit) on the same network
- A USB drive plugged into the TV
- A Samsung account, for the certificate
- A JDK, 1.8 or newer (`java -version` shows it)
- 6 GB of free disk space and 4 GB of RAM
- This repository: `git clone https://github.com/josiasmartins/penserver-tv.git`, or **Code > Download ZIP** on GitHub

### 1. Download Tizen Studio

Get `web-ide_Tizen_Studio_6.1_windows-64.exe` (about 630 MB) from the [official download folder](https://download.tizen.org/sdk/Installer/tizen-studio_6.1/).

### 2. Install it with the TV extensions

1. Run the installer and accept the license.
2. Choose the install folder. The commands below assume `C:\tizen-studio`; adjust them if you pick another.
3. Keep **Launch the Package Manager** checked and click **Finish**.
4. In Package Manager, open the **Extension SDK** tab and install **TV Extensions** and **Samsung Certificate Extension** (2.0.73 or newer).

### 3. Enable Developer Mode

1. On the TV, open **Apps**.
2. Open the apps **Settings** (required on 2024 and newer models) and type **12345**. The **123** button shows a number pad.
3. Switch **Developer mode** to **On**.
4. Enter the **PC's** IP address. `ipconfig` shows it.
5. Restart the TV: unplug it for 30 seconds, or hold the power button until the Samsung logo appears.

Note the TV's IP address in its network settings.

### 4. Connect

1. In Tizen Studio open **Tools > Device Manager > Remote Device Manager** and click **+**.
2. Enter the TV's IP address and switch **Connection** on.
3. Right-click the TV in Device Manager and choose **Permit to install applications**, if the option is there.

### 5. Certificate

1. Open **Tools > Certificate Manager** and click **+**.
2. Choose **Samsung**, then **TV**, and name the profile `PenServer`.
3. Create an author certificate and sign in with your Samsung account.
4. Create a distributor certificate. It must include the TV's DUID, filled in from the connected TV.

Back up the author certificate: updates must be signed with the same one.

### 6. Set the admin key

Work on a copy, so the real key never reaches Git. From the repository folder:

```powershell
Copy-Item -Recurse tv ..\penserver-tv-instalar
```

```powershell
notepad ..\penserver-tv-instalar\service\service.js
```

Near the top of the file, change `CHAVE_ADMIN` only. Leave `CHAVE_PADRAO` as it is. Use a long random value.

### 7. Build, sign and install

From the repository folder:

```powershell
C:\tizen-studio\tools\ide\bin\tizen.bat build-web -- ..\penserver-tv-instalar
```

```powershell
C:\tizen-studio\tools\ide\bin\tizen.bat package -t wgt -s PenServer -- ..\penserver-tv-instalar\.buildResult
```

```powershell
C:\tizen-studio\tools\sdb.exe devices
```

Replace `TV_NAME` with the name listed by the last command:

```powershell
C:\tizen-studio\tools\ide\bin\tizen.bat install -n "PenServer TV.wgt" -t TV_NAME -- ..\penserver-tv-instalar\.buildResult
```

If it only says `Failed to install`, ask the TV for the reason:

```powershell
Copy-Item "..\penserver-tv-instalar\.buildResult\PenServer TV.wgt" ..\penserver.wgt
```

```powershell
C:\tizen-studio\tools\sdb.exe push ..\penserver.wgt /home/owner/share/tmp/sdk_tools/tmp/penserver.wgt
```

```powershell
C:\tizen-studio\tools\sdb.exe shell 0 vd_appinstall PenSrv0001.PenServerTV /home/owner/share/tmp/sdk_tools/tmp/penserver.wgt
```

### 8. Test

Open the app on the TV. In the commands below replace `TV_IP`, `ADMIN_KEY` and `TOKEN` with your values.

Is the server up? Expect `401`:

```powershell
curl.exe -i http://TV_IP:8099/arquivos
```

Create a user and copy the returned token:

```powershell
Invoke-RestMethod -Method Post -Uri http://TV_IP:8099/usuarios -Headers @{ Authorization = "Bearer ADMIN_KEY" } -Body '{"nome":"teste"}'
```

Upload a file:

```powershell
Invoke-RestMethod -Method Put -Uri "http://TV_IP:8099/arquivos?caminho=Teste%2Fleiame.md" -Headers @{ Authorization = "Bearer TOKEN" } -InFile README.md
```

List the files:

```powershell
Invoke-RestMethod -Uri http://TV_IP:8099/arquivos -Headers @{ Authorization = "Bearer TOKEN" }
```

Open **Saves** on the TV screen: the user and the file should appear.

### Updating the app

Data stays on the USB drive. Get the new code, delete the old `penserver-tv-instalar` folder, then repeat steps 6 and 7 with the **same** certificate and admin key.

### Troubleshooting

| Symptom | What to check |
|---|---|
| `The remote name could not be resolved` | A placeholder such as `TV_IP` was not replaced |
| Connection refused or timeout | TV on, app opened, same network, correct IP. The service may not have started, even if the screen says it did |
| `503` | Read `erro` in the response: the admin key was not changed, or the USB drive is unavailable |
| `401` with a token | Wrong or incomplete token |
| `pendrive não encontrado` on screen | USB drive not mounted; plug it in and send the request again |
| `1010 : App install fail` | Usually the certificate: check the profile and the DUID |
| TV not listed by `sdb devices` | Developer Mode on, PC IP correct, TV restarted |

## Remote control
Up/Down picks a page in the menu. OK or Right enters it, Left or Back returns to the menu, and Back on the menu exits.

| Page | Shows |
|---|---|
| Início | Server status, API address, on/off button and totals |
| Saves | Users and their records (Up/Down: user, Left/Right: page) |
| Armazenamento | Disks reported by the TV and space used by each user |
| Hardware | Model, firmware, Tizen, processor, memory, screen and network |
| Monitor | CPU and memory use, measured every 2 seconds while the page is open |
| Sobre | App version and project information |

Items the TV does not report show as `não disponível`.

The screen has no password: anyone using the TV can see user names and records.

## Tests
After changing `src/service`, run `npm run build`; a test fails if the bundle is out of date.

Node 22.8 or newer: `npm test` or `npm run coverage`.

## Status
Automated tests use a simulated TV. Installation, the API and writing to the USB drive were also checked on a QN43QEF1AGXZD (Tizen 10).
The API uses plain HTTP, so keep it on your home network.
