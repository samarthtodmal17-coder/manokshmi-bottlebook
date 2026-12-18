# Manokshmi BottleBook - desktop app (Tauri v2, Windows)

PET bottle manufacturing management: sales / purchase / GST bills, party ledger, production, stock, machines and moulds, staff and wages, WhatsApp bills (text, image, PDF), UPI QR, A4 and 80mm thermal printing.
Data lives in one SQLite file (`%APPDATA%\in.manokshmitechnologies.bottlebook\bottlebook.db`). Backups go to `Documents\Manokshmi BottleBook Backups`, exports (CSV, PDF, bill images) to `Documents\Manokshmi BottleBook Exports`.

- Licence product id (register EXACTLY this in the admin page): `manokshmi-bottlebook`
- Licence server: https://licensing-platform.pages.dev (the app sends only key, product id, PC id, version)
- GitHub repo (public, needed by the updater): `samarthtodmal17-coder/manokshmi-bottlebook`
- Never edit `src-tauri/migrations/0001_init.sql`. A database change = a NEW file `0002_*.sql` + a new `Migration` entry in `src-tauri/src/main.rs`.
- The version must be identical in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` and `APP_VERSION` in `www/tauri-integration.js` (`npm test` checks this).
- `www/index.html` is generated from the browser edition (`tools/fixtures/browser-edition-v10.html`) by `tools/build-www.py`. To change the app, change the browser edition and rebuild: `python tools/build-www.py tools/fixtures/browser-edition-v10.html www/index.html`. (`npm test` fails if the two do not match.)

## One-time setup (first release only)
1. GitHub -> top right `+` -> New repository -> name `manokshmi-bottlebook` -> **Public** -> do not add a README -> Create repository.
2. Repo -> Settings -> Secrets and variables -> Actions -> New repository secret. Add two secrets (same values as RestroBill / BarBill / CarCare, because the updater public key in `tauri.conf.json` is the same one):
   - `TAURI_SIGNING_PRIVATE_KEY` - the whole text of your existing signing key file
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` - its password
   Paste them only into the GitHub boxes. Never into chat, files or the repo.
3. Repo -> Settings -> Actions -> General -> Workflow permissions -> "Read and write permissions" -> Save.
4. Admin page (https://licensing-platform.pages.dev/admin.html) -> Products -> add product id `manokshmi-bottlebook`, name "Manokshmi BottleBook".

## Ship the first version (PowerShell, one command per line)
```powershell
cd "C:\Desktop\BILLING SOFTWARE\Latest Version\Restaurant\manokshmi-bottlebook"
npm install
npm test
git init
git branch -M main
git remote add origin https://github.com/samarthtodmal17-coder/manokshmi-bottlebook.git
git ls-remote --tags origin
git add -A
git commit -m "Manokshmi BottleBook 0.1.0"
git tag v0.1.0
git push origin main --tags
```
`npm test` must end with "failed: 0" in every line. `git ls-remote --tags origin` must print nothing (the tag is unused). Then: GitHub -> Actions -> wait for the green build -> Releases -> open the **draft** -> check it has the `.exe`, `.msi` and `latest.json` -> Publish release -> install the `.exe` on your own PC and test before selling.

## Every later release
1. Change the version in the four places above (e.g. 0.1.1). 2. `npm test`. 3. Run the git block again with a new tag (check the tag is unused first with `git ls-remote --tags origin`). 4. Publish the draft, install, test.

## Selling checklist
1. Admin -> Products: `manokshmi-bottlebook` exists.
2. Issue a **trial** licence (with expiry) and a **paid** licence (price). Send the key to the customer.
3. Customer installs the `.exe`, types the key (internet needed only once). Test the same key on a second PC: it must say "already activated on a different device".
4. The app re-checks the licence every 14 days when online. Offline use never locks the customer out.
5. Customer changes PC: on the OLD PC, Settings -> "Save backup file..." (or copy `Documents\Manokshmi BottleBook Backups`). In admin, move the key to the new PC. On the NEW PC install the app, enter the key, Settings -> Restore backup -> choose the file.
6. Expired / revoked licence: only the activation screen appears; shop data is never deleted.

## Not tested by the automatic tests
Real printers (A4 and 80mm), the installer, auto-update on a real PC, WhatsApp app / Web on a real PC, UPI QR scan with a real phone, the real licensing website. Test these on your own PC before the first sale.
