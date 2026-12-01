import datetime
import os
import re
import zmq
from pathlib import Path

PORT = int(os.environ.get("LOGGER_PORT", 5566))

# writes logs to the logs folder
LOG_DIR = Path(os.environ.get("LOGGER_DIR", Path(__file__).resolve().parent.parent / "logs"))
LOG_DIR.mkdir(parents=True, exist_ok=True)

socket = zmq.Context().socket(zmq.REP)
socket.bind(f"tcp://*:{PORT}")
print(f"Logging service listening on port {PORT}...")
print(f"Writing logs to {LOG_DIR}")


def log_path(name):
    return LOG_DIR / f"{name}_log.txt"


def log(name, level, message):
    """Log a message. Creates a new {name}_log.txt file if one doesn't already exist."""
    if not name or not level or not message:
        return {"error": "log needs name, level, and message"}
    time = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with open(log_path(name), "a", encoding="utf-8") as file:
        file.write(f"{time} [{level}]: {message}\n")
    return {"status": "ok"}


def get_log(name):
    """Returns the entire log file."""
    file_path = log_path(name)
    try:
        with open(file_path, "r", encoding="utf-8") as file:
            lines = file.readlines()
    except FileNotFoundError:
        return {"error": f"no log exists yet for {name}"}

    result = []
    for line in lines:
        result.append(line.rstrip("\n"))
    return {"status": "ok", "lines": result}


def get_log_n(name, n):
    """Returns the last n lines of a log file."""
    try:
        n = int(n)
    except (TypeError, ValueError):
        return {"error": "last must be a whole number"}
    if n <= 0:
        return {"error": "last must be positive"}

    file_path = log_path(name)
    try:
        with open(file_path, "r", encoding="utf-8") as file:
            lines = file.readlines()
    except FileNotFoundError:
        return {"error": f"no log exists yet for {name}"}

    total = len(lines)
    if total < n:
        return {"error": f"log for {name} has only {total} lines (fewer than {n})"}

    result = []
    i = total - n
    while i < total:
        result.append(lines[i].rstrip("\n"))
        i += 1

    return {"status": "ok", "lines": result}


while True:
    try:
        # examples: log: {"action": "log", "name": "game-library-viewer", "level": "INFO", "message": "Loaded 12 games"}
        #           read: {"action": "read", "name": "game-library-viewer"}
        #           read_last_n: {"action": "read_last_n", "last": 2, "name": "game-library-viewer"}
        req = socket.recv_json()
    except ValueError:
        socket.send_json({"error": "Request must be JSON"})
        continue
    print(f"Received: {req}")

    if not isinstance(req, dict):
        socket.send_json({"error": "Request must be a JSON object"})
        continue

    action = req.get("action")
    name = req.get("name")

    try:
        if action == "read":
            reply = get_log(name)
        elif action == "read_last_n":
            reply = get_log_n(name, req.get("last"))
        elif action == "log":
            reply = log(name, req.get("level"), req.get("message"))
        else:
            reply = {"error": "action must be one of: log, read, read_last_n"}
    except Exception as e:
        print(f"Error: {e}")
        reply = {"error": f"Could not process request: {e}"}

    socket.send_json(reply)
    print(f"Replied: {reply}")