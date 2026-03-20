"""
AuraSafety — Web Server
Serves the driver safety monitoring website.
Run:  python server.py
"""

import os
import ssl
from flask import Flask, render_template, send_from_directory

app = Flask(__name__)


@app.route("/")
def landing():
    return render_template("index.html")


@app.route("/monitor")
def monitor():
    return render_template("monitor.html")


@app.route("/favicon.ico")
def favicon():
    return send_from_directory(
        os.path.join(app.root_path, "static"),
        "favicon.ico",
        mimetype="image/x-icon",
    )


if __name__ == "__main__":
    # For local development: http://localhost:5000
    # Camera & sensors work on localhost without HTTPS.
    #
    # For LAN access from a phone on the same Wi-Fi you need HTTPS.
    # Uncomment the ssl_context line and generate a self-signed cert:
    #   openssl req -x509 -newkey rsa:2048 -keyout key.pem -out cert.pem -days 365 -nodes
    #
    # Then access via https://<your-lan-ip>:5000 on your phone.

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=True,
        # ssl_context=("cert.pem", "key.pem"),  # uncomment for HTTPS
    )
