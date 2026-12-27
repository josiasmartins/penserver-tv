# PenServer TV

A save-game server that runs on a Samsung Tizen TV and keeps everything on a USB drive.

## Features
- One account per user, authenticated by a bearer token (only its hash is stored)
- Versioned binary saves, per emulator and game or per file path
- The last 10 versions are kept; uploading unchanged content creates no new version
- On-TV screen listing users and their records
- The same API can run on a PC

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

## Setup
1. Change `CHAVE_ADMIN` in `tv/service/config.js`. The API answers 503 while it has the default value.
2. Import the `tv/` folder into Tizen Studio, sign it with your Samsung certificate and install it on a TV in Developer Mode.
3. Plug in the USB drive and open the app. The screen shows the server address.

Run on a PC instead: `PENDRIVE=/path CHAVE_ADMIN=your-key npm start`

## Remote control
Up/Down: user. Left/Right: page. OK: refresh. Back: exit.

The screen has no password: anyone using the TV can see user names and records.

## Tests
Node 22.8 or newer: `npm test` or `npm run coverage`.

## Status
Tested with a simulated TV only. It has not been validated on a real TV yet.
The API uses plain HTTP, so keep it on your home network.
