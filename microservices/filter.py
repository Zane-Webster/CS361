import os
import pathlib
import sys
import zmq

# repo root on the path, so `from services...` works when this file is run directly
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[3]))

PORT = int(os.environ.get('FILTER_PORT', 5558)) # FILTER_PORT=5600 python zmq_filter.py to change it

def filter_by_field(category: str, options: list, items: list[dict]) -> list[dict]:
    matching_items = []

    for item in items:
        if category not in item:
            continue

        value = item[category]

        if isinstance(value, list):
            if any(option in value for option in options):
                matching_items.append(item)

        elif value in options:
            matching_items.append(item)

    return matching_items

def valid_request(req) -> bool:
    '''Checks the request has a category, a non-empty options list and a list of items'''

    if not isinstance(req, dict):
        return False

    category = req.get('category')
    options = req.get('options')
    items = req.get('items')

    if not isinstance(category, str) or not isinstance(options, list) or len(options) == 0:
        return False

    if not isinstance(items, list):
        return False

    for item in items:
        if not isinstance(item, dict):
            return False

    # the category is either a database category or a key of the items
    if len(items) == 0:
        return True

    for item in items:
        if category in item:
            return True

    return False

def handle_request(req) -> dict:
    '''Builds the response for one request'''

    if not valid_request(req):
        return {
            'status': 400,
            'items': 'Invalid request format: must follow README.'
        }

    try:
        # process list based on the category
        filtered_list = filter_by_field(req['category'], req['options'], req['items'])

        return {
            'status': 200,
            'items': filtered_list
        }

    except Exception as err:
        print(f'Error occurred processing request: {err}')
        return {
            'status': 500,
            'items': 'Error processing request.'
        }

def main():
    context = zmq.Context() # sets up environment to create sockets
    socket = context.socket(zmq.REP) # reply type socket
    socket.setsockopt(zmq.RCVTIMEO, 1000)
    socket.setsockopt(zmq.LINGER, 0)
    socket.bind(f'tcp://*:{PORT}') # * indicates all available networks

    print(f'Listening on port {PORT}... (Ctrl+C to terminate)')

    while True:
        try:
            req = socket.recv_json()

        except zmq.Again:
            continue

        except KeyboardInterrupt:
            break

        except ValueError:
            socket.send_json({
                'status': 400,
                'items': 'Invalid request format: must be sent as JSON.'
            })
            continue

        socket.send_json(handle_request(req))

    context.destroy()


if __name__ == '__main__':
    main()
