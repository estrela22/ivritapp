import re
from pathlib import Path

import pytest

from app import create_app

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture()
def client():
    return create_app().test_client()


def test_index_serves_app(client):
    r = client.get("/")
    assert r.status_code == 200
    html = r.get_data(as_text=True)
    assert "Hebraico passo a passo" in html
    assert '/manifest.webmanifest' in html


def test_every_asset_referenced_by_index_exists(client):
    html = client.get("/").get_data(as_text=True)
    refs = [r for r in re.findall(r'(?:src|href)="(/[^"#]+)"', html)]
    assert refs
    for ref in refs:
        assert client.get(ref).status_code == 200, ref


def test_manifest_and_icons(client):
    r = client.get("/manifest.webmanifest")
    assert r.status_code == 200
    assert r.mimetype == "application/manifest+json"
    data = r.get_json(force=True)
    assert data["display"] == "standalone"
    for icon in data["icons"]:
        assert client.get(icon["src"]).status_code == 200


def test_service_worker_at_root(client):
    r = client.get("/sw.js")
    assert r.status_code == 200
    assert r.headers["Service-Worker-Allowed"] == "/"


def test_every_shell_file_in_service_worker_exists(client):
    sw = (ROOT / "static" / "sw.js").read_text(encoding="utf-8")
    shell = re.findall(r'"(/[^"]*)"', sw.split("const SHELL")[1].split("];")[0])
    for path in shell:
        assert client.get(path).status_code == 200, path


def test_health(client):
    assert client.get("/healthz").get_json()["status"] == "ok"
