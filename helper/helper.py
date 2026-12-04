#!/usr/bin/env python3
"""Image Grabber gallery helper: runs gallery-dl for the Chrome extension.

Chrome starts this program through native messaging and talks to it over
stdin/stdout: each message is a 4-byte little-endian length, then UTF-8 JSON.

Messages from the extension:
  {"type": "hello"}                              -> {"type": "hello", ...status}
  {"type": "download", "url": U, "dest": D,
   "cookiesBrowser": B|null}                     -> stream of "file" messages, then "done"
  {"type": "cancel"}                             -> stops the running download
  {"type": "reveal", "path": P}                  -> shows the folder in Finder / the file manager

Only the Python standard library is used, nothing is run through a shell, only
http(s) addresses are accepted, and files are only written inside the home folder.
"""

import json
import os
import struct
import subprocess
import sys
import threading

VERSION = "1"
COOKIE_BROWSERS = {"chrome", "chromium", "brave", "edge", "opera", "vivaldi"}
MAX_MESSAGE = 1024 * 1024

_write_lock = threading.Lock()


# --- Native messaging framing ----------------------------------------------------


def read_message(stream):
    """Read one message, or None at end of input."""
    header = stream.read(4)
    if len(header) < 4:
        return None
    (length,) = struct.unpack("<I", header)
    if length > MAX_MESSAGE:
        raise ValueError("message too large")
    return json.loads(stream.read(length).decode("utf-8"))


def encode_message(obj):
    data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    return struct.pack("<I", len(data)) + data


def send(obj, stream=None):
    stream = stream or sys.stdout.buffer
    with _write_lock:
        stream.write(encode_message(obj))
        stream.flush()


# --- Checks ------------------------------------------------------------------------


def valid_url(url):
    return isinstance(url, str) and url.startswith(("http://", "https://")) and len(url) < 8192 and "\n" not in url


def inside_home(path, home=None):
    """True when path is an absolute path inside the user's home folder."""
    if not isinstance(path, str) or not os.path.isabs(path):
        return False
    home = os.path.realpath(home or os.path.expanduser("~"))
    real = os.path.realpath(path)
    return real == home or real.startswith(home + os.sep)


def build_args(gallery_dl, url, dest, cookies_browser=None):
    args = [gallery_dl, "--no-colors", "-d", dest]
    if cookies_browser:
        args += ["--cookies-from-browser", cookies_browser]
    return args + ["--", url]


def parse_output_line(line):
    """gallery-dl prints one path per file when piped; '# ' marks files it skipped."""
    line = line.rstrip("\r\n")
    if not line:
        return None
    if line.startswith("# "):
        return {"path": line[2:], "skipped": True}
    return {"path": line, "skipped": False}


# --- Actions -------------------------------------------------------------------------


def hello(gallery_dl):
    status = {"type": "hello", "version": VERSION, "galleryDl": gallery_dl, "home": os.path.expanduser("~")}
    try:
        out = subprocess.run([gallery_dl, "--version"], capture_output=True, text=True, timeout=20)
        status["galleryDlVersion"] = out.stdout.strip() or None
        status["ok"] = out.returncode == 0
    except (OSError, subprocess.SubprocessError) as err:
        status["ok"] = False
        status["error"] = f"Can't run gallery-dl: {err}"
    return status


def reveal(path):
    if not inside_home(path):
        return {"type": "reveal", "ok": False, "error": "Only folders inside your home folder can be shown"}
    target = path if os.path.isdir(path) else os.path.dirname(path)
    try:
        if sys.platform == "darwin":
            subprocess.Popen(["open", target])
        else:
            subprocess.Popen(["xdg-open", target], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return {"type": "reveal", "ok": True}
    except OSError as err:
        return {"type": "reveal", "ok": False, "error": str(err)}


class Download:
    def __init__(self, gallery_dl, msg):
        self.gallery_dl = gallery_dl
        self.msg = msg
        self.proc = None
        self.cancelled = False

    def start(self):
        url, dest = self.msg.get("url"), self.msg.get("dest")
        browser = self.msg.get("cookiesBrowser") or None
        if not valid_url(url):
            return send({"type": "done", "ok": False, "error": "Not a web address"})
        if not inside_home(dest):
            return send({"type": "done", "ok": False, "error": "The download folder must be inside your home folder"})
        if browser and browser not in COOKIE_BROWSERS:
            return send({"type": "done", "ok": False, "error": f"Unknown browser for cookies: {browser}"})
        os.makedirs(dest, exist_ok=True)
        try:
            self.proc = subprocess.Popen(
                build_args(self.gallery_dl, url, dest, browser),
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                start_new_session=True,
            )
        except OSError as err:
            return send({"type": "done", "ok": False, "error": f"Can't run gallery-dl: {err}"})
        threading.Thread(target=self._watch, daemon=True).start()

    def _watch(self):
        errors = []

        def read_err():
            for line in self.proc.stderr:
                line = line.strip()
                if line:
                    errors.append(line)
                    del errors[:-20]

        t = threading.Thread(target=read_err, daemon=True)
        t.start()
        files = skipped = 0
        first_path = None
        for line in self.proc.stdout:
            item = parse_output_line(line)
            if not item:
                continue
            if item["skipped"]:
                skipped += 1
            else:
                files += 1
            first_path = first_path or item["path"]
            send({"type": "file", **item, "files": files, "skippedCount": skipped})
        code = self.proc.wait()
        t.join(timeout=2)
        folder = os.path.dirname(first_path) if first_path else None
        error = None
        if self.cancelled:
            error = "Cancelled"
        elif code != 0:
            error = next((e.split("]", 2)[-1].strip() for e in reversed(errors) if "[error]" in e), None)
            error = error or (errors[-1] if errors else f"gallery-dl stopped (exit code {code})")
        send(
            {
                "type": "done",
                "ok": code == 0 and not self.cancelled,
                "code": code,
                "files": files,
                "skippedCount": skipped,
                "folder": folder,
                "error": error,
            }
        )

    def cancel(self):
        self.cancelled = True
        if self.proc and self.proc.poll() is None:
            try:
                os.killpg(self.proc.pid, 15)
            except OSError:
                self.proc.terminate()


def main(argv):
    gallery_dl = "gallery-dl"
    if "--gallery-dl" in argv:
        gallery_dl = argv[argv.index("--gallery-dl") + 1]
    download = None
    stdin = sys.stdin.buffer
    while True:
        try:
            msg = read_message(stdin)
        except (ValueError, json.JSONDecodeError):
            send({"type": "error", "error": "Bad message"})
            continue
        if msg is None:
            break  # Chrome closed the connection
        kind = msg.get("type")
        if kind == "hello":
            send(hello(gallery_dl))
        elif kind == "download" and download is None:
            download = Download(gallery_dl, msg)
            download.start()
        elif kind == "cancel" and download:
            download.cancel()
        elif kind == "reveal":
            send(reveal(msg.get("path")))
        else:
            send({"type": "error", "error": f"Unknown message: {kind}"})
    if download:
        download.cancel()


if __name__ == "__main__":
    main(sys.argv[1:])
