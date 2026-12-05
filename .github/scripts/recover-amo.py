"""Recover an existing AMO submission without uploading a second copy."""
import base64
import hashlib
import hmac
import io
import json
import os
import pathlib
import sys
import time
import uuid
import zipfile
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

AMO = "https://addons.mozilla.org"
MANIFEST = json.loads(pathlib.Path("manifest.json").read_text())
VERSION = MANIFEST["version"]
ADDON_ID = MANIFEST["browser_specific_settings"]["gecko"]["id"]
VERSION_ID = sys.argv[1]
ENDPOINT = f"{AMO}/api/v5/addons/addon/{quote(ADDON_ID, safe='')}/versions/{quote(VERSION_ID, safe='')}/"


def jwt():
    def encode(data):
        return base64.urlsafe_b64encode(data).rstrip(b"=")
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {"iss": os.environ["AMO_JWT_ISSUER"], "iat": now,
               "exp": now + 60, "jti": uuid.uuid4().hex}
    unsigned = b".".join(encode(json.dumps(obj).encode()) for obj in (header, payload))
    signature = hmac.new(os.environ["AMO_JWT_SECRET"].encode(), unsigned, hashlib.sha256).digest()
    return (unsigned + b"." + encode(signature)).decode()


def fetch(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname != "addons.mozilla.org" or parts.port not in (None, 443):
        raise ValueError("Unexpected AMO URL")
    request = Request(url, headers={"User-Agent": "DIR HELPER release recovery"})
    # Credentials must not follow redirects to mirrors.
    request.add_unredirected_header("Authorization", "JWT " + jwt())
    with urlopen(request, timeout=60) as response:
        return response.read()


def save_signed(data, file_info):
    expected_hash = file_info.get("hash", "")
    actual_hash = "sha256:" + hashlib.sha256(data).hexdigest()
    if expected_hash and expected_hash.lower() != actual_hash:
        raise ValueError("AMO XPI hash mismatch")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        signed_manifest = json.loads(archive.read("manifest.json"))
        if signed_manifest["version"] != VERSION:
            raise ValueError("Incorrect version in XPI")
        if signed_manifest["browser_specific_settings"]["gecko"]["id"] != ADDON_ID:
            raise ValueError("Incorrect extension ID in XPI")
        names = {name.lower() for name in archive.namelist()}
        if not {"meta-inf/mozilla.rsa", "meta-inf/mozilla.sf"} <= names:
            raise ValueError("XPI does not contain the Mozilla signature")
    output = pathlib.Path("dist") / f"recovered-{VERSION}.xpi"
    output.parent.mkdir(exist_ok=True)
    output.write_bytes(data)
    print(f"Verified signed package: {output}", flush=True)


def main():
    deadline = time.monotonic() + 2 * 60 * 60
    while True:
        try:
            version = json.loads(fetch(ENDPOINT))
            if version.get("version") != VERSION or version.get("channel") != "unlisted":
                raise ValueError("Unexpected AMO version/channel")
            file_info = version.get("file") or {}
            status = file_info.get("status")
            print(f"AMO {VERSION}: file status={status!r}, reviewed={version.get('reviewed')!r}", flush=True)
            if status == "public":
                save_signed(fetch(file_info["url"]), file_info)
                return
            if status == "disabled" and version.get("reviewed"):
                raise ValueError("AMO version is disabled after review; inspect Developer Hub")
        except HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504):
                raise RuntimeError(f"AMO API returned HTTP {exc.code}") from None
            print(f"Transient AMO HTTP {exc.code}; retrying", flush=True)
        except (URLError, TimeoutError):
            print("Transient AMO network error; retrying", flush=True)
        if time.monotonic() >= deadline:
            raise TimeoutError("AMO approval still pending after two hours; rerun recovery without resubmission")
        time.sleep(60)


if __name__ == "__main__":
    main()
