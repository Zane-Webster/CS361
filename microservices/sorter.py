import os
import zmq

# Ports can be changed without editing the file: SORT_PORT=5600 python sorter.py
PORT = int(os.environ.get("SORT_PORT", 5557))
SIZER_PORT = int(os.environ.get("SIZER_PORT", 5560))

socket = zmq.Context().socket(zmq.REP)
socket.bind(f"tcp://*:{PORT}")
print(f"Sorting service listening on port {PORT}...")

def alph_sorter(data, reverse=False):
    """ When given a list, sorts it by alphabetical or reverse alphabetical order. """
    data = (sorted(data, key=str.lower, reverse=reverse))
    return data

def get_size(path, timeout=2000):
    """ Calls to file_sizer.py over ZMQ to get the file size in bytes. """
    socket = zmq.Context().socket(zmq.REQ)
    socket.setsockopt(zmq.RCVTIMEO, timeout)
    socket.setsockopt(zmq.LINGER, 0)
    socket.connect(f"tcp://localhost:{SIZER_PORT}")
    try:
        socket.send_json(str(path))
        size = socket.recv_json()
        if size is not None:
            return size
        else:
            return 0
    except zmq.Again:
        print(f"Service on port {SIZER_PORT} not responding for {path}")
        return 0
    finally:
        socket.close()

def size_sorter(paths):
    """ When given a list of directory paths, sorts them by size. """
    sizes = {path: get_size(path) for path in paths}
    return sorted(paths, key=lambda p: sizes[p], reverse=True)

def field_sorter(data, field, reverse=False):
    """ When given a list of dictionaries, sorts them by one field. Items without that field go last. """
    with_field = [item for item in data if item.get(field) is not None]
    without_field = [item for item in data if item.get(field) is None]
    with_field = sorted(with_field, key=lambda item: item[field], reverse=reverse)
    return with_field + without_field


while True:
    try:
        req = socket.recv_json()
    except ValueError:
        socket.send_json({"error": "Request must be JSON"})
        continue

    # Accept list or dictionary requests.
    # FIELD sorting requires a dictionary with a field name.
    if isinstance(req, dict):
        key = req.get("key")
        data = req.get("data")
    elif isinstance(req, list) and len(req) == 2:
        key, data = req
    else:
        socket.send_json({"error": "Request must be [key, data] or {key, data}"})
        continue

    try:
        if not isinstance(data, list):
            reply = {"error": "data must be a list"}
        elif key == "ALPH":
            reply = alph_sorter(data)
        elif key == "REVALPH":
            reply = alph_sorter(data, reverse=True)
        elif key == "SIZE":
            reply = size_sorter(data)
        elif key == "FIELD":
            if not isinstance(req, dict) or not isinstance(req.get("field"), str):
                reply = {"error": "FIELD needs a 'field' name"}
            else:
                reply = field_sorter(data, req["field"], bool(req.get("reverse", False)))
        else:
            reply = {"error": "key must be one of: ALPH, REVALPH, SIZE, FIELD"}
    except Exception as e:
        print(f"Error: {e}")
        reply = {"error": f"Could not sort the data: {e}"}
    socket.send_json(reply)
