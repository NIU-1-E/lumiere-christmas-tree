#!/usr/bin/env python3
"""LUMIÈRE phone gateway — serve this folder over your Wi-Fi and show a QR code.

Usage:
    python tools/serve-mobile.py            # serve and print the address
    python tools/serve-mobile.py --open     # also open the QR image for scanning

Only the standard library is required for the server itself. A small vendored
copy of python-qrcode (BSD-3-Clause) plus Pillow draws the QR image; if either
is missing the server still works and prints the URL.
"""

from __future__ import annotations

import argparse
import functools
import gzip
import http.server
import json
import mimetypes
import os
import signal
import socket
import sys
import urllib.parse
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENDOR = Path(__file__).resolve().parent / "_vendor"
if VENDOR.exists():
    sys.path.insert(0, str(VENDOR))
STATE_FILE = ROOT / "mobile-server.json"


def enable_utf8_console() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
        except Exception:
            pass


def lan_ip() -> str:
    """Best-effort local Wi-Fi / Ethernet address (no packets are sent)."""
    candidates: list[str] = []
    for probe in ("8.8.8.8", "1.1.1.1", "10.255.255.255"):
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.settimeout(0.3)
            s.connect((probe, 80))
            candidates.append(s.getsockname()[0])
            s.close()
        except OSError:
            pass
    try:
        candidates.append(socket.gethostbyname(socket.gethostname()))
    except OSError:
        pass
    for ip in candidates:
        if ip and not ip.startswith("127.") and not ip.startswith("169.254."):
            return ip
    return "127.0.0.1"


def make_qr(url: str) -> Path | None:
    try:
        import qrcode
        from qrcode.image.pil import PilImage
    except Exception:
        return None
    try:
        qr = qrcode.QRCode(
            version=None,
            error_correction=qrcode.constants.ERROR_CORRECT_M,
            box_size=18,
            border=4,
        )
        qr.add_data(url)
        qr.make(fit=True)
        image = qr.make_image(image_factory=PilImage).convert("RGB")
        out = ROOT / "mobile-qr.png"
        image.save(out, "PNG", optimize=True)
        return out
    except Exception as exc:  # pragma: no cover - optional nicety
        print(f"  (QR image skipped: {exc})")
        return None


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt: str, *args) -> None:  # noqa: D401
        pass

    def do_GET(self) -> None:
        """Serve the single-file page gzipped when the client supports it.

        A full index.html is ~0.9 MB because it embeds its fonts. On a phone
        gateway (especially through a tunnel) gzip cuts that nearly in half.
        Other assets keep SimpleHTTPRequestHandler's normal behaviour.
        """
        if "gzip" in self.headers.get("Accept-Encoding", "").lower():
            path_only = urllib.parse.urlsplit(self.path).path
            if path_only.endswith("/") or path_only.lower().endswith(".html"):
                fs_path = self.translate_path(self.path)
                if os.path.isdir(fs_path):
                    fs_path = os.path.join(fs_path, "index.html")
                if os.path.isfile(fs_path):
                    try:
                        raw = Path(fs_path).read_bytes()
                        body = gzip.compress(raw, compresslevel=6, mtime=0)
                        ctype = mimetypes.guess_type(fs_path)[0] or "text/html"
                        if ctype.startswith("text/"):
                            ctype += "; charset=utf-8"
                        self.send_response(200)
                        self.send_header("Content-Type", ctype)
                        self.send_header("Content-Encoding", "gzip")
                        self.send_header("Content-Length", str(len(body)))
                        self.send_header("Vary", "Accept-Encoding")
                        self.end_headers()
                        self.wfile.write(body)
                        return
                    except OSError:
                        pass
        super().do_GET()

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


class Gateway(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def stop_running() -> bool:
    """Stop the gateway recorded in mobile-server.json, if it is still ours."""
    if not STATE_FILE.exists():
        return False
    try:
        info = json.loads(STATE_FILE.read_text(encoding="utf-8"))
        pid = int(info.get("pid", 0))
        if pid <= 1 or pid == os.getpid():
            raise ValueError("invalid pid")
        # Only signal a process that still looks like our Python script.
        proc_file = Path(f"/proc/{pid}/cmdline")
        if Path("/proc").exists():
            cmd = proc_file.read_text(errors="ignore")
            if "serve-mobile.py" not in cmd:
                raise ValueError("pid no longer belongs to serve-mobile.py")
        else:
            import subprocess
            check = subprocess.run(
                ["powershell", "-NoProfile", "-Command",
                 f"(Get-CimInstance Win32_Process -Filter 'ProcessId={pid}').CommandLine"],
                capture_output=True, text=True, timeout=5,
            ).stdout
            if "serve-mobile.py" not in check:
                raise ValueError("pid no longer belongs to serve-mobile.py")
        os.kill(pid, signal.SIGTERM)
        try:
            STATE_FILE.unlink()
        except OSError:
            pass
        print(f"  Gateway stopped (pid {pid}).")
        return True
    except Exception as exc:
        print(f"  No running gateway found ({exc}).")
        try:
            STATE_FILE.unlink()
        except OSError:
            pass
        return False


def bind_server(host: str, start_port: int):
    for port in range(start_port, start_port + 12):
        try:
            handler = functools.partial(QuietHandler, directory=str(ROOT))
            return Gateway((host, port), handler), port
        except OSError:
            continue
    raise SystemExit("No free port found. Close another server or pass --port.")


def main() -> int:
    enable_utf8_console()
    ap = argparse.ArgumentParser(description="Serve LUMIÈRE to phones on your Wi-Fi")
    ap.add_argument("--host", default="0.0.0.0", help="interface to bind (default: all)")
    ap.add_argument("--port", type=int, default=8765, help="first port to try")
    ap.add_argument("--open", action="store_true", help="open the QR image after starting")
    ap.add_argument("--no-qr", action="store_true", help="skip QR generation")
    ap.add_argument("--stop", action="store_true", help="stop the gateway recorded in mobile-server.json")
    args = ap.parse_args()

    if args.stop:
        stop_running()
        return 0

    ip = lan_ip()
    server, port = bind_server(args.host, args.port)
    url = f"http://{ip}:{port}/"
    try:
        STATE_FILE.write_text(json.dumps({
            "pid": os.getpid(), "port": port, "url": url,
        }, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass

    print()
    print("  LUMIÈRE · 手机访问入口")
    print("  " + "─" * 44)
    print(f"  手机与电脑连接同一 Wi-Fi，然后访问：\n\n      {url}\n")
    if ip == "127.0.0.1":
        print("  未找到局域网地址：请确认电脑已连接 Wi-Fi 后重试。")
    print("  首次启动若 Windows 弹出防火墙提示，请允许“专用网络”。")

    qr_path = None if args.no_qr else make_qr(url)
    if qr_path:
        print(f"  二维码已保存：{qr_path.name}（可用手机相机 / 微信扫一扫）")
        print(f"  电脑上打开：{qr_path}")
    print("  按 Ctrl+C 结束共享。\n")
    if args.open and qr_path:
        try:
            webbrowser.open(qr_path.as_uri())
        except Exception:
            pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Server stopped.")
    finally:
        server.server_close()
        try:
            info = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if int(info.get("pid", 0)) == os.getpid():
                STATE_FILE.unlink()
        except Exception:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
