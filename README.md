# Office Ledger

Python (FastAPI + SQLite) backend and React frontend. One office computer runs everything.

## Run (Windows)
1. Install Python 3.10+ (tick "Add Python to PATH").
2. Double-click `start.bat`, then open http://localhost:8000.
3. First visit: create the admin account and SAVE the recovery code shown.
4. Other PCs on the same network: http://<this-PC-IP>:8000 (allow port 8000 in Windows Firewall).

## Where the data is
- `backend/data/ledger.db`  (SQLite database - the live data)
- `backend/data/backups/`   (automatic daily copy, last 30 kept)
- Admin > Users & access > "Download backup (JSON)" exports everything as JSON.
Copy the `backend/data` folder to an external drive regularly.

## Developing the frontend
Node 18+: `cd frontend && npm install && npm run dev` (proxies /api to port 8000), `npm run build` to rebuild `frontend/dist`.

## Excel import (admin)
Ledger > **Import Excel**: choose the office and the monthly .xlsx sheet. A preview shows what will be added; nothing is saved until you confirm. Entries, the kharcha block and the settlement block are read. Re-uploading the same sheet is safe (existing records are skipped).
