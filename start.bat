@echo off
cd /d %~dp0
if not exist backend\.venv ( py -3 -m venv backend\.venv )
call backend\.venv\Scripts\activate
pip install -q -r backend\requirements.txt
if not exist frontend\dist (
  cd frontend & call npm install & call npm run build & cd ..
)
echo.
echo  Office Ledger is starting.
echo  On this computer open:   http://localhost:8000
echo  On other office PCs use: http://THIS-PC-IP-ADDRESS:8000   (find it with: ipconfig)
echo  Keep this window open while people are working.
echo.
python backend\run.py
pause
