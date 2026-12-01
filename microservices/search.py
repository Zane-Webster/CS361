##################################################
#
#   Search Microservice
#
#   Port 5561
#
#   SEND {data, search, optional:field}:
#       data: Send full JSON data
#       search: The string you are searching for in the JSON data
#       field (optional):The JSON field at which you want to search  
#
#   Response will look like:
#       {
#           "status": 200,    
#           "response": {
#               "result": 
#                   [
#                        {"id": 1, "name": "Caleb", "gpa": 3.50}
#                   ]
#           }   
#       }   
#
##################################################
import zmq, json, os

PORT = int(os.environ.get("SEARCH_PORT", 5561))

context = zmq.Context()
socket = context.socket(zmq.REP)
socket.bind(f'tcp://*:{PORT}')

print(f'Listening on port {PORT}... (Ctrl+C to terminate)')

####################
#
# FUNCTIONS
#
####################

def get_nested_value(item, field):
    # Traverse each field separated by dots
    # If there are no dots, access the top-level field
    for key in field.split("."):
        item = item[key]

    return item

def verify_req(req):
    # Verify request is a JSON object
    if not isinstance(req, dict):
        return "Request must be a JSON object"

    # Verify required keys exist
    if not all(key in req for key in ("data", "search")):
        return "Missing required fields"

    # Pull arguments from request
    data = req["data"]
    search = req["search"]

    # Verify argument types
    if not isinstance(data, list):
        return "Data must be an array"

    if not isinstance(search, str):
        return "Search must be a string"

    # Verify data is not empty
    if not data:
        return "Data cannot be empty"

    if "field" in req:
        field = req["field"]

        if not isinstance(field, str):
            return "Field must be a string"

        # Verify specified field exists somewhere in the dataset
        for item in data:
            try:
                get_nested_value(item, field)
                break
            except (KeyError, TypeError):
                continue
        else:
            return f"Field '{field}' not found in dataset"
        
    return None

# Recursively searches dictionaries/lists to find all possible matching search strings
def search_values(item, search):
    if isinstance(item, dict):
        return any(search_values(value, search) for value in item.values())

    if isinstance(item, list):
        return any(search_values(value, search) for value in item)

    return search in str(item).lower()

####################
#
# MAIN LOOP
#
####################

while True:
    # Receive request
    raw_req = socket.recv()

    status = 200

    # Try to load, verify and process it
    try:    
        req = json.loads(raw_req)

        verification_error = verify_req(req)

        if verification_error:
            status = 400
            response = {"result": verification_error}
        else:
            result = []

            # Pull arguments from request
            data = req["data"]
            search = req["search"].lower()

            if "field" in req:
                field = req["field"]

                # Field-specific search
                for item in data:
                    try:
                        value = get_nested_value(item, field)
                    except (KeyError, TypeError):
                        continue

                    if search_values(value, search):
                        result.append(item)
            else:
                # General search
                for item in data:
                    if search_values(item, search):
                        result.append(item)

            response = {"result": result}

    # Should rarely occur
    except Exception as e:
        status = 400
        response = {"result": str(e)}

    # Send response
    socket.send_json({
        "status": status,
        "response": response
    })