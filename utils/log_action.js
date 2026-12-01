const sendRequest = require('./zmq');

async function logAction(message) {
    await sendRequest({
        action: "log",
        name: "wardogs",
        level: "INFO",
        message: message
    }, "logger");
}

module.exports = logAction;