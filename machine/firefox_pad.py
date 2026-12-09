"""Serve the portable build and a read-only USB controller feed on loopback."""
import argparse
import errno
import importlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import time
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def load_hidapi():
    packages = Path(os.environ["LOCALAPPDATA"]) / "TheseusFieldCopy" / f"python-{sys.implementation.cache_tag}"
    sys.path.insert(0, str(packages))
    try:
        import hid
    except ModuleNotFoundError:
        print("Installing the USB reader for Theseus Field Copy…", flush=True)
        subprocess.run(
            [sys.executable, "-m", "pip", "install", "--disable-pip-version-check", "--only-binary=:all:", "--target",
             str(packages), "hidapi==0.16.0"], check=True
        )
        importlib.invalidate_caches()
        import hid
    return hid


class UsbPad:
    def __init__(self, hid):
        self.hid = hid
        self.last_report = (0, b"")
        self.stop = threading.Event()

    def read(self):
        while not self.stop.is_set():
            pad = self.hid.device()
            try:
                pad.open(0x057e, 0x2019)
                while not self.stop.is_set():
                    data = pad.read(64, 500)
                    if len(data) >= 9 and data[0] == 0x30:
                        self.last_report = (time.monotonic(), bytes(data[:9]))
            except OSError:
                self.last_report = (0, b"")
            finally:
                pad.close()
            self.stop.wait(.75)

    def report(self):
        when, data = self.last_report
        return data if time.monotonic() - when < .5 else b""


class GameHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 4

    def do_GET(self):
        if self.headers.get("Host") != self.server.host:
            self.send_error(403)
            return
        path = self.path.partition("?")[0]
        if path == "/":
            self.reply(200, "text/html; charset=utf-8", self.server.game_path.read_bytes())
        elif path == "/usb-pad":
            if self.headers.get("Sec-Fetch-Site") not in (None, "same-origin"):
                self.send_error(403)
                return
            data = self.server.pad.report()
            self.reply(200 if data else 204, "application/octet-stream", data)
        else:
            self.send_error(404)

    def reply(self, code, content_type, data):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if data:
            try:
                self.wfile.write(data)
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
                pass

    def log_message(self, *_):
        pass


def firefox_path():
    candidates = [shutil.which("firefox.exe")]
    for variable in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        if directory := os.environ.get(variable):
            candidates.append(Path(directory) / "Mozilla Firefox" / "firefox.exe")
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return str(candidate)
    raise SystemExit("Firefox was not found. Run again with --no-browser and open the printed address in Firefox.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("game", type=Path)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    game_path = args.game.resolve(strict=True)
    firefox = None if args.no_browser else firefox_path()
    url = "http://127.0.0.1:27332/?pad=local"
    try:
        station = ThreadingHTTPServer(("127.0.0.1", 27332), GameHandler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE and getattr(error, "winerror", None) != 10048:
            raise
        # A second launch should use the existing USB reader and the same save origin.
        connection = HTTPConnection("127.0.0.1", 27332, timeout=3)
        try:
            connection.request("GET", "/")
            response = connection.getresponse()
            current = game_path.read_bytes()
            matches = response.status == 200 and response.read(len(current) + 1) == current
        finally:
            connection.close()
        if not matches:
            raise SystemExit("A different build or service is using the controller port. "
                             "If the old Theseus launcher is open, close its window and run this launcher again.")
        print(f"Using the running controller bridge at {url}", flush=True)
        if firefox:
            subprocess.Popen([firefox, "-new-tab", url])
        return
    with station as server:
        server.host = "127.0.0.1:27332"
        server.game_path = game_path
        server.pad = UsbPad(load_hidapi())
        reader = threading.Thread(target=server.pad.read, daemon=True)
        reader.start()
        print(f"Theseus Field Copy · {url}", flush=True)
        print("Keep this window open while you play. Close it to stop the USB reader.", flush=True)
        try:
            if firefox:
                subprocess.Popen([firefox, "-new-tab", url])
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            server.pad.stop.set()
            reader.join(timeout=1)


if __name__ == "__main__":
    main()
