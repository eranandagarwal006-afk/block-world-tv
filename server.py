#!/usr/bin/env python3
"""Block World TV — TV + phone controller server (Python stdlib only).

MacBook serves the game (TV page) and the phone controller page on the
home Wi-Fi. The original game file is never modified: the TV page is the
downloadable game HTML with tv-bridge.js injected before </body>.

Run:  python3 server.py            (HTTP — drag-look works, tilt may not)
      python3 server.py --https    (needs cert.pem/key.pem, see README;
                                    required for iPhone tilt sensors)
"""
import argparse
import json
import socket
import ssl
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
_CANDIDATES=[
  HERE/"game.html",
 ]
GAME=next((g for g in _CANDIDATES if g.exists()),_CANDIDATES[0])
STATE = {"joy": {"x": 0, "y": 0}, "buttons": {}, "look": {"yaw": 0, "pitch": 0}}
LAST = {"t": None}


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return socket.gethostbyname(socket.gethostname())
    finally:
        s.close()


def tv_page():
    if not GAME.exists():
        return None
    html = GAME.read_text(encoding="utf-8", errors="replace")
    bridge = (HERE / "tv-bridge.js").read_text(encoding="utf-8")
    transfer = (HERE / "world-transfer.js").read_text(encoding="utf-8")
    webcam = (HERE / "webcam-head-look.js").read_text(encoding="utf-8")
    inject = "<script>\n" + bridge + "\n</script><script>\n" + transfer + "\n</script><script>\n" + webcam + "\n</script>"
    if "</body>" in html:
        return html.replace("</body>", inject + "</body>", 1)
    return html + inject


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="text/html; charset=utf-8"):
        data = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            ip = lan_ip()
            self._send(200, f"""<!doctype html><meta name=viewport
content='width=device-width,initial-scale=1'><title>Block World TV</title>
<body style='font-family:system-ui;text-align:center;padding:24px'>
<h1>🧱 Block World TV — TV mode</h1>
<p>On this MacBook (TV screen): <a href='/tv'>open the game</a>, tap Play.</p>
<p>On the phone (same Wi-Fi): <b>http://{ip}:{self.server.server_port}/controller</b></p>
<p>Joystick walks · drag box or tilt looks · buttons jump/break/place.</p>""")
        elif self.path == "/tv":
            page = tv_page()
            if page is None:
                self._send(500, f"Game file not found at {GAME}")
            else:
                self._send(200, page)
        elif self.path == "/controller":
            self._send(200, (HERE / "controller.html").read_text(encoding="utf-8"))
        elif self.path == "/state":
            age = None if LAST["t"] is None else int((time.time() - LAST["t"]) * 1000)
            self._send(200, json.dumps({**STATE, "age_ms": age}), "application/json")
        else:
            self._send(404, "not found", "text/plain")

    def do_POST(self):
        if self.path != "/input":
            self._send(404, "not found", "text/plain")
            return
        try:
            n = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(n) or b"{}")
            def clamp(v): return max(-1.0,min(1.0,float(v))) if isinstance(v,(int,float)) else 0
            if isinstance(data.get("joy"),dict): STATE["joy"]={"x":clamp(data["joy"].get("x",0)),"y":clamp(data["joy"].get("y",0))}
            if isinstance(data.get("look"),dict): STATE["look"]={"yaw":clamp(data["look"].get("yaw",0)),"pitch":clamp(data["look"].get("pitch",0))}
            if isinstance(data.get("buttons"),dict): STATE["buttons"]={k:bool(data["buttons"].get(k)) for k in ("jump","break","place")}
            LAST["t"] = time.time()
            self._send(200, '{"ok":true}', "application/json")
        except (ValueError, TypeError):
            self._send(400, '{"ok":false}', "application/json")

    def log_message(self, *args):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8766)
    ap.add_argument("--https", action="store_true",
                    help="serve HTTPS with cert.pem/key.pem beside this file")
    args = ap.parse_args()
    server = ThreadingHTTPServer(("0.0.0.0", args.port), Handler)
    scheme = "http"
    if args.https:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(HERE / "cert.pem", HERE / "key.pem")
        server.socket = ctx.wrap_socket(server.socket, server_side=True)
        scheme = "https"
    ip = lan_ip()
    print("🧱 Block World TV — TV mode")
    print(f"  TV / MacBook : {scheme}://localhost:{args.port}/tv   (then tap Play)")
    print(f"  Phone control: {scheme}://{ip}:{args.port}/controller")
    print("  Phone and MacBook must be on the same Wi-Fi. Ctrl+C stops.")
    if not GAME.exists():
        print(f"  WARNING: game file missing: {GAME}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
