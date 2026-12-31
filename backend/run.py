import uvicorn
if __name__ == "__main__":
    # 0.0.0.0 lets other PCs on the office network open http://<this-pc-ip>:8000
    uvicorn.run("main:app", host="0.0.0.0", port=8000)
