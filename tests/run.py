"""Run the browser tests against built sites: python tests/run.py [name ...]

Build first with npm run build and python build.py --video-test.
Every test gets its own local server, so nothing else needs to be running.
"""

import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TESTS = ROOT / "tests"
# Most tests open the desk in dist/. These need another build or address.
SITES = {"receiver": ("dist-video", "songbook/"), "songbook_links": ("dist-songbook", "")}
WORKERS = 3
TIMEOUT = 180


class Server(ThreadingHTTPServer):
    # The default queue of 5 refuses some of the page's modules on Windows.
    request_queue_size = 128


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def run(name: str) -> tuple[str, bool, float, str]:
    folder, path = SITES.get(name, ("dist", ""))
    site = ROOT / folder
    if not (site / "index.html").exists():
        return name, False, 0, f"{folder}/ is missing. Build it first.\n"
    start = time.monotonic()
    with Server(("127.0.0.1", 0), partial(Quiet, directory=str(site))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/{path}"
        try:
            done = subprocess.run([sys.executable, "-X", "utf8", str(TESTS / f"{name}.py"), url], cwd=ROOT,
                                  stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                  text=True, encoding="utf-8", errors="replace", timeout=TIMEOUT)
            passed, output = done.returncode == 0, done.stdout
        except subprocess.TimeoutExpired:
            passed, output = False, f"Timed out after {TIMEOUT} seconds.\n"
        finally:
            server.shutdown()
    return name, passed, time.monotonic() - start, output


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    # New test files join the run automatically. Helpers have no main block.
    found = sorted(f.stem for f in TESTS.glob("*.py")
                   if f.name != "run.py" and "__main__" in f.read_text(encoding="utf-8"))
    names = sys.argv[1:] or found
    if unknown := set(names) - set(found):
        print("Unknown tests:", ", ".join(sorted(unknown)))
        return 1
    if "songbook_links" in names and not (ROOT / "songbook.local.json").exists():
        print("SKIP songbook_links (needs the private songbook.local.json)")
        names = [name for name in names if name != "songbook_links"]
    failed = 0
    with ThreadPoolExecutor(WORKERS) as pool:
        for name, passed, seconds, output in pool.map(run, names):
            print(f"{'PASS' if passed else 'FAIL'} {name} ({seconds:.0f}s)", flush=True)
            if not passed:
                failed += 1
                print(output, flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
