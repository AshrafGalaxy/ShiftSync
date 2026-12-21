import os
import re
import subprocess
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"

ANSI_RE = re.compile(r"\x1b\[[0-?]*[ -/]*[@-~]")


def clean_line(raw: str) -> str:
    text = ANSI_RE.sub("", raw)
    text = text.replace("\r", "").replace("\n", "")
    text = "".join(ch for ch in text if 32 <= ord(ch) <= 126)
    return text.strip()


def stream(label: str, proc: subprocess.Popen) -> None:
    if proc.stdout is None:
        return
    for raw in proc.stdout:
        line = clean_line(raw)
        if line:
            print(f"{label}: {line}", flush=True)


def stop_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    else:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


def main() -> int:
    venv_python = BACKEND_DIR / "venv311" / "Scripts" / "python.exe"
    py = str(venv_python) if venv_python.exists() else sys.executable
    npm = "npm.cmd" if os.name == "nt" else "npm"

    env = os.environ.copy()
    env["NO_COLOR"] = "1"
    env["FORCE_COLOR"] = "0"
    env["TERM"] = "dumb"
    env["PYTHONUNBUFFERED"] = "1"
    env["NEXT_TELEMETRY_DISABLED"] = "1"

    print("Starting backend on http://127.0.0.1:8000", flush=True)
    print("Starting frontend on http://localhost:3000", flush=True)
    print("Press Ctrl+C to stop both servers.", flush=True)

    backend = subprocess.Popen(
        [py, "-m", "uvicorn", "main:app", "--port", "8000", "--reload", "--no-use-colors"],
        cwd=str(BACKEND_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    frontend = subprocess.Popen(
        [npm, "run", "dev"],
        cwd=str(FRONTEND_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    t_back = threading.Thread(target=stream, args=("backend", backend), daemon=True)
    t_front = threading.Thread(target=stream, args=("frontend", frontend), daemon=True)
    t_back.start()
    t_front.start()

    try:
        while backend.poll() is None and frontend.poll() is None:
            threading.Event().wait(0.5)
    except KeyboardInterrupt:
        print("Stopping servers.", flush=True)
    finally:
        stop_tree(backend)
        stop_tree(frontend)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
