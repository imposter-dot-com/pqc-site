# server.py: a small flask api so the website can run shor's algorithm on qiskit.
#
#   GET  /api/health      is the server up, and which qiskit it has
#   POST /api/shor/run    {"N": 15, "a": 7, "shots": 1024}  ->  counts, period r, factors, circuit drawing
#
# start it with:  python server.py   (then open the simulator page; it finds the server on its own)
# the website works without it too: it then shows a saved qiskit run from ../public/qiskit/.
from __future__ import annotations

import os
from math import gcd
from random import Random

from flask import Flask, jsonify, request

import shor_qiskit as sq

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 10 * 1024 * 1024  # the 10 MB upload limit from the project plan


# the website runs on another port (astro dev: 4321), so the browser needs permission to call us
@app.after_request
def allow_browser(resp):
    resp.headers["Access-Control-Allow-Origin"] = os.environ.get("ALLOW_ORIGIN", "*")
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return resp


@app.get("/api/health")
def health():
    import qiskit
    import qiskit_aer
    return jsonify(ok=True, qiskit=qiskit.__version__, qiskit_aer=qiskit_aer.__version__, max_n=sq.MAX_N, max_shots=sq.MAX_SHOTS)


@app.post("/api/shor/run")
def shor_run():
    body = request.get_json(silent=True) or {}
    try:
        N = int(body.get("N", 15))
        shots = int(body.get("shots", 1024))
        a = body.get("a")
        if a is None:  # no base given: pick a random one that shares no factor with N
            choices = [x for x in range(2, N) if gcd(x, N) == 1]
            a = Random().choice(choices) if choices else 2
        a = int(a)
    except (TypeError, ValueError):
        return jsonify(error="N, a and shots must be whole numbers"), 400
    try:
        out = sq.run_shor(N, a, shots=shots)
    except ValueError as e:
        return jsonify(error=str(e)), 400
    out["source"] = "live"
    return jsonify(out)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print(f"Qiskit server on http://localhost:{port}  (Ctrl+C to stop)")
    app.run(host="127.0.0.1", port=port)
