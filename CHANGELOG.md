# Changelog

## 1.2.0 - 2026-12-27
- Consistent status codes: 401 says what is missing, unknown routes are 404, wrong methods are 405 with `Allow`, a missing file is 404 (also in its version history) and an overloaded server answers 503
- At most 2,000 simultaneous connections: 5,000 at once crashed the service on the TV
- Load test script (`scripts/load-test.js`)
- Faster: the drive is written in 256 KB blocks, downloads use larger blocks and the TV screen reads the drive and the hardware less often
- New TV screen with a side menu: home, saves, storage, hardware, live monitor and about
- Button on the TV screen to turn the server off and on
- Green app icon
- A USB drive plugged in after the service started is now detected on the next request
- Fixed installation on Tizen 10: the TV rejects the service ID `PenSrv0001.PenServerTV.service`; it is now `PenSrv0001.PenServerService`
- Tizen 9: the service is a single bundled file, started through `wrt:service`, and listens as soon as it loads
- If the USB drive is unavailable, the server answers 503 with the reason
- Server sources moved to `src/service`
- Green accent colors on the TV screen
- Removed the PC server (`servidor-pc.js`, `npm start`): the API runs only on the TV

## 1.1.0 - 2026-12-27
- File API (`/arquivos`) to sync save folders by path, with client modification time
- Uploading unchanged content no longer creates a new version
- Only the last 10 versions of each save or file are kept (before: all of them)
- Maximum upload raised from 32 MB to 128 MB

## 1.0.0 - 2026-12-27
- HTTP API to create users and store versioned emulator saves on a USB drive
- On-TV screen to browse users and records
- Automated tests with 100% coverage of the application code
