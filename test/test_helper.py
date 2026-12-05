"""Tests for helper/helper.py and helper/install.sh. Run: python3 -m unittest discover -s test -p 'test_*.py'"""
import io
import json
import shutil
import os
import struct
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "helper"))
import helper  # noqa: E402

FAKE_GDL = os.path.join(ROOT, "test", "fixtures", "fake-gallery-dl")
HOME = os.path.expanduser("~")


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def frame(obj):
    return helper.encode_message(obj)


def read_all(data):
    stream, out = io.BytesIO(data), []
    while True:
        msg = helper.read_message(stream)
        if msg is None:
            return out
        out.append(msg)


class Framing(unittest.TestCase):
    def test_round_trip(self):
        msg = {"type": "hello", "text": "naïve ✓"}
        self.assertEqual(read_all(frame(msg) + frame({"n": 2})), [msg, {"n": 2}])

    def test_length_is_little_endian_uint32(self):
        data = frame({"a": 1})
        self.assertEqual(struct.unpack("<I", data[:4])[0], len(data) - 4)

    def test_too_large(self):
        with self.assertRaises(ValueError):
            helper.read_message(io.BytesIO(struct.pack("<I", helper.MAX_MESSAGE + 1)))


class Checks(unittest.TestCase):
    def test_valid_url(self):
        self.assertTrue(helper.valid_url("https://example.com/album/1"))
        self.assertTrue(helper.valid_url("http://example.com/"))
        for bad in ["file:///etc/passwd", "-o", "javascript:alert(1)", "https://a.com/\nx", 5, None]:
            self.assertFalse(helper.valid_url(bad), bad)

    def test_inside_home(self):
        self.assertTrue(helper.inside_home(os.path.join(HOME, "Downloads", "x")))
        self.assertTrue(helper.inside_home(HOME))
        self.assertFalse(helper.inside_home("/etc"))
        self.assertFalse(helper.inside_home(os.path.join(HOME, "..", "etc")))
        self.assertFalse(helper.inside_home("Downloads/x"))
        self.assertFalse(helper.inside_home(None))

    def test_build_args(self):
        self.assertEqual(
            helper.build_args("gdl", "https://a.com/g", "/h/D"),
            ["gdl", "--no-colors", "-d", "/h/D", "--", "https://a.com/g"],
        )
        self.assertEqual(
            helper.build_args("gdl", "https://a.com/g", "/h/D", "chrome"),
            ["gdl", "--no-colors", "-d", "/h/D", "--cookies-from-browser", "chrome", "--", "https://a.com/g"],
        )

    def test_parse_output_line(self):
        self.assertEqual(helper.parse_output_line("/x/a.jpg\n"), {"path": "/x/a.jpg", "skipped": False})
        self.assertEqual(helper.parse_output_line("# /x/a.jpg\n"), {"path": "/x/a.jpg", "skipped": True})
        self.assertIsNone(helper.parse_output_line("\n"))


class HelperProcess(unittest.TestCase):
    """Run helper.py as Chrome would, with framed messages on stdin."""

    def run_helper(self, messages, keep_open=0.0):
        proc = subprocess.Popen(
            [sys.executable, os.path.join(ROOT, "helper", "helper.py"), "--gallery-dl", FAKE_GDL],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
        )
        for m in messages:
            proc.stdin.write(frame(m))
            proc.stdin.flush()
            if m.get("type") == "download":
                time.sleep(keep_open)
        out = []
        if keep_open:
            # Chrome keeps the port open until "done": read until then, then close.
            while True:
                msg = helper.read_message(proc.stdout)
                if msg is None:
                    break
                out.append(msg)
                if msg["type"] == "done":
                    break
            proc.stdin.close()
            proc.wait(timeout=10)
            return out
        stdout, _ = proc.communicate(timeout=20)
        return read_all(stdout)

    def test_hello(self):
        [msg] = self.run_helper([{"type": "hello"}])
        self.assertTrue(msg["ok"])
        self.assertEqual(msg["galleryDlVersion"], "9.9.9-fake")
        self.assertEqual(msg["home"], HOME)

    def test_download_streams_files_then_done(self):
        with tempfile.TemporaryDirectory(dir=HOME) as dest:
            msgs = self.run_helper([{"type": "download", "url": "https://x.test/album/7", "dest": dest}], keep_open=0.1)
            files = [m for m in msgs if m["type"] == "file"]
            done = msgs[-1]
            self.assertEqual(len(files), 3)
            self.assertTrue(done["ok"])
            self.assertEqual(done["files"], 3)
            self.assertEqual(done["folder"], os.path.join(dest, "fakesite", "7"))
            # Second run: everything is already there.
            msgs = self.run_helper([{"type": "download", "url": "https://x.test/album/7", "dest": dest}], keep_open=0.1)
            self.assertEqual(msgs[-1]["files"], 0)
            self.assertEqual(msgs[-1]["skippedCount"], 3)

    def test_cookies_are_passed_only_for_known_browsers(self):
        with tempfile.TemporaryDirectory(dir=HOME) as dest:
            msgs = self.run_helper(
                [{"type": "download", "url": "https://x.test/a/1", "dest": dest, "cookiesBrowser": "brave"}], keep_open=0.1
            )
            self.assertTrue(msgs[-1]["ok"])
            args = load_json(os.path.join(dest, "fake-gdl-args.json"))
            self.assertIn("--cookies-from-browser", args)
            self.assertEqual(args[args.index("--cookies-from-browser") + 1], "brave")
            [done] = self.run_helper(
                [{"type": "download", "url": "https://x.test/a/1", "dest": dest, "cookiesBrowser": "evil; rm"}]
            )
            self.assertFalse(done["ok"])

    def test_unsupported_url_reports_gallery_dl_error(self):
        with tempfile.TemporaryDirectory(dir=HOME) as dest:
            msgs = self.run_helper([{"type": "download", "url": "https://x.test/unsupported", "dest": dest}], keep_open=0.1)
            self.assertFalse(msgs[-1]["ok"])
            self.assertEqual(msgs[-1]["error"], "Unsupported URL 'https://x.test/unsupported'")

    def test_refuses_bad_destination_and_url(self):
        [done] = self.run_helper([{"type": "download", "url": "https://x.test/a", "dest": "/etc"}])
        self.assertFalse(done["ok"])
        [done] = self.run_helper([{"type": "download", "url": "file:///etc/passwd", "dest": HOME}])
        self.assertFalse(done["ok"])

    def test_cancel(self):
        with tempfile.TemporaryDirectory(dir=HOME) as dest:
            proc = subprocess.Popen(
                [sys.executable, os.path.join(ROOT, "helper", "helper.py"), "--gallery-dl", FAKE_GDL],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
            )
            proc.stdin.write(frame({"type": "download", "url": "https://x.test/slow/1", "dest": dest}))
            proc.stdin.flush()
            first = helper.read_message(proc.stdout)
            self.assertEqual(first["type"], "file")
            proc.stdin.write(frame({"type": "cancel"}))
            proc.stdin.flush()
            while True:
                msg = helper.read_message(proc.stdout)
                if msg["type"] == "done":
                    break
            proc.stdin.close()
            proc.wait(timeout=10)
            self.assertFalse(msg["ok"])
            self.assertEqual(msg["error"], "Cancelled")
            self.assertLess(msg["files"], 150)


class Installer(unittest.TestCase):
    def install(self, browser_dir, data_dir, *args, tty="/nonexistent"):
        env = dict(
            os.environ,
            IMAGE_GRABBER_BROWSER_DIRS=browser_dir,
            IMAGE_GRABBER_DATA_DIR=data_dir,
            IMAGE_GRABBER_TTY=tty,
            GALLERY_DL=FAKE_GDL,
        )
        return subprocess.run(
            ["bash", os.path.join(ROOT, "helper", "install.sh"), *args], env=env, capture_output=True, text=True
        )

    def test_registers_given_extension_id(self):
        with tempfile.TemporaryDirectory() as tmp:
            browser, data = os.path.join(tmp, "browser"), os.path.join(tmp, "data")
            os.makedirs(browser)
            ext_id = "a" * 32
            r = self.install(browser, data, "--extension-id", ext_id)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            manifest = load_json(os.path.join(browser, "NativeMessagingHosts", "io.github.mattbx.image_grabber.json"))
            self.assertEqual(manifest["allowed_origins"], [f"chrome-extension://{ext_id}/"])
            self.assertEqual(manifest["type"], "stdio")
            wrapper = manifest["path"]
            self.assertTrue(os.access(wrapper, os.X_OK))
            with open(wrapper, encoding="utf-8") as f:
                self.assertIn(FAKE_GDL, f.read())
            # The installed helper answers.
            out = subprocess.run([wrapper], input=frame({"type": "hello"}), capture_output=True, timeout=20)
            self.assertTrue(read_all(out.stdout)[0]["ok"])

    def test_finds_unpacked_extension_from_preferences(self):
        with tempfile.TemporaryDirectory() as tmp:
            browser, data = os.path.join(tmp, "browser"), os.path.join(tmp, "data")
            os.makedirs(os.path.join(browser, "Default"))
            ext_id = "b" * 32
            prefs = {"extensions": {"settings": {ext_id: {"path": ROOT}, "c" * 32: {"path": "/elsewhere"}}}}
            with open(os.path.join(browser, "Default", "Secure Preferences"), "w", encoding="utf-8") as f:
                json.dump(prefs, f)
            r = self.install(browser, data)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            manifest = load_json(os.path.join(browser, "NativeMessagingHosts", "io.github.mattbx.image_grabber.json"))
            self.assertEqual(manifest["allowed_origins"], [f"chrome-extension://{ext_id}/"])

    def test_finds_another_copy_of_image_grabber(self):
        # Loaded from a different folder than the one the installer runs from.
        with tempfile.TemporaryDirectory() as tmp:
            browser, data, copy = (os.path.join(tmp, d) for d in ("browser", "data", "other-clone"))
            os.makedirs(os.path.join(browser, "Profile 1"))
            os.makedirs(os.path.join(copy, "helper"))
            shutil.copy(os.path.join(ROOT, "manifest.json"), copy)
            shutil.copy(os.path.join(ROOT, "helper", "helper.py"), os.path.join(copy, "helper"))
            ext_id = "e" * 32
            with open(os.path.join(browser, "Profile 1", "Preferences"), "w", encoding="utf-8") as f:
                json.dump({"extensions": {"settings": {ext_id: {"path": copy}}}}, f)
            r = self.install(browser, data)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            manifest = load_json(os.path.join(browser, "NativeMessagingHosts", "io.github.mattbx.image_grabber.json"))
            self.assertEqual(manifest["allowed_origins"], [f"chrome-extension://{ext_id}/"])

    def test_asks_for_the_id_when_it_cant_find_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            browser, data = os.path.join(tmp, "browser"), os.path.join(tmp, "data")
            os.makedirs(browser)
            answers = os.path.join(tmp, "answers")
            ext_id = "f" * 32
            with open(answers, "w") as f:
                f.write(f"not an id\n  {ext_id}  \n")
            r = self.install(browser, data, tty=answers)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("Copy ID", r.stdout)
            self.assertIn("paste the ID here (Cmd+V) and press Return", r.stdout)
            manifest = load_json(os.path.join(browser, "NativeMessagingHosts", "io.github.mattbx.image_grabber.json"))
            self.assertEqual(manifest["allowed_origins"], [f"chrome-extension://{ext_id}/"])

    def test_without_an_id_it_explains_what_to_do(self):
        with tempfile.TemporaryDirectory() as tmp:
            browser, data = os.path.join(tmp, "browser"), os.path.join(tmp, "data")
            os.makedirs(browser)
            r = self.install(browser, data)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("paste the ID from the Image Grabber popup", r.stderr)

    def test_rejects_malformed_id_and_uninstalls(self):
        with tempfile.TemporaryDirectory() as tmp:
            browser, data = os.path.join(tmp, "browser"), os.path.join(tmp, "data")
            os.makedirs(browser)
            self.assertNotEqual(self.install(browser, data, "--extension-id", "x; rm -rf /").returncode, 0)
            self.assertEqual(self.install(browser, data, "--extension-id", "d" * 32).returncode, 0)
            self.assertEqual(self.install(browser, data, "--uninstall").returncode, 0)
            self.assertFalse(os.path.exists(os.path.join(browser, "NativeMessagingHosts", "io.github.mattbx.image_grabber.json")))
            self.assertFalse(os.path.exists(data))


if __name__ == "__main__":
    unittest.main()
