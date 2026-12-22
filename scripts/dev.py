import os
import re
import socket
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
    # Preserve printable UTF-8 text while stripping control characters
    text = "".join(ch for ch in text if ch.isprintable())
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


def port_in_use(port: int) -> bool:
    for host in ("127.0.0.1", "::1"):
        family = socket.AF_INET6 if ":" in host else socket.AF_INET
        try:
            with socket.socket(family, socket.SOCK_STREAM) as sock:
                sock.settimeout(0.3)
                if sock.connect_ex((host, port)) == 0:
                    return True
        except OSError:
            continue
    return False


def main() -> int:
    for port, name in ((8000, "backend"), (3000, "frontend")):
        if port_in_use(port):
            print(f"Error: port {port} ({name}) is already in use.", flush=True)
            print("Stop the existing process using that port and try again.", flush=True)
            return 1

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

    exit_code = 0
    try:
        while backend.poll() is None and frontend.poll() is None:
            threading.Event().wait(0.5)
        if backend.poll() is not None:
            print(f"Backend exited with code {backend.returncode}.", flush=True)
            exit_code = backend.returncode or 1
        elif frontend.poll() is not None:
            print(f"Frontend exited with code {frontend.returncode}.", flush=True)
            exit_code = frontend.returncode or 1
    except KeyboardInterrupt:
        print("Stopping servers.", flush=True)
    finally:
        stop_tree(backend)
        stop_tree(frontend)
        t_back.join(timeout=1.0)
        t_front.join(timeout=1.0)

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
