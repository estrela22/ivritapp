"""Servidor Flask do Hebraico passo a passo.

Serve o aplicativo (HTML, CSS e JS em /static) como um PWA instalável:
manifesto, service worker na raiz (para funcionar offline) e uma rota de saúde.
O progresso do estudante fica no próprio aparelho (localStorage).
"""
import os

from flask import Flask, Response, jsonify, send_from_directory

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")
VERSION = "1.0.0"


def create_app() -> Flask:
    app = Flask(__name__, static_folder=STATIC_DIR, static_url_path="/static")
    app.config["JSON_AS_ASCII"] = False

    @app.after_request
    def headers(resp: Response) -> Response:
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("Referrer-Policy", "same-origin")
        path = resp.headers.get("Content-Type", "")
        if "text/html" in path:
            resp.headers["Cache-Control"] = "no-cache"
        return resp

    @app.get("/")
    def index() -> Response:
        return send_from_directory(STATIC_DIR, "index.html")

    @app.get("/manifest.webmanifest")
    def manifest() -> Response:
        resp = send_from_directory(STATIC_DIR, "manifest.webmanifest")
        resp.headers["Content-Type"] = "application/manifest+json"
        resp.headers["Cache-Control"] = "no-cache"
        return resp

    @app.get("/sw.js")
    def service_worker() -> Response:
        # Na raiz, para o service worker controlar o site inteiro.
        resp = send_from_directory(STATIC_DIR, "sw.js")
        resp.headers["Content-Type"] = "application/javascript"
        resp.headers["Cache-Control"] = "no-cache"
        resp.headers["Service-Worker-Allowed"] = "/"
        return resp

    @app.get("/healthz")
    def healthz():
        return jsonify(status="ok", version=VERSION)

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    app.run(host="0.0.0.0", port=port, debug=os.environ.get("FLASK_DEBUG") == "1")
