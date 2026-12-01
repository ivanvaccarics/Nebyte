#!/usr/bin/env python3
"""Minimal FigCraft control-channel client (newline-delimited JSON over loopback TCP).

Launch FigCraft with a control port first:

    FIGCRAFT_CONTROL_DIR="$PWD/.figcraft-control" \
    FIGCRAFT_CONTROL_TOKEN="0123456789abcdef0123456789abcdef" \
    "/Applications/FigCraft.app/Contents/MacOS/FigCraft" \
      --control 7982 --automation-read-root "$PWD" --automation-write-root "$PWD"

Then point PORT at that port.
"""
import json
import os
import socket


def _read_token(port):
    token = os.environ.get("FIGCRAFT_CONTROL_TOKEN", "")
    if token:
        return token
    control_dir = os.environ.get(
        "FIGCRAFT_CONTROL_DIR",
        os.path.expanduser("~/Library/Application Support/FigCraft/control"),
    )
    with open(os.path.join(control_dir, f"{port}.token")) as handle:
        return handle.read().strip()


class Client:
    def __init__(self, port=None, token=None):
        self.port = int(port or os.environ.get("PORT", "7982"))
        self.token = token or _read_token(self.port)
        self.sock = socket.create_connection(("127.0.0.1", self.port), timeout=70)
        self.buf = b""
        self.next_id = 1
        self.first = True

    def call(self, method, params=None, timeout_ms=None):
        rid = self.next_id
        self.next_id += 1
        req = {"id": rid, "method": method, "params": params or {}}
        if timeout_ms:
            req["timeoutMs"] = timeout_ms
        if self.first:
            req["token"] = self.token
            self.first = False
        self.sock.sendall(json.dumps(req).encode() + b"\n")
        while b"\n" not in self.buf:
            chunk = self.sock.recv(1 << 20)
            if not chunk:
                raise RuntimeError("connection closed by the app")
            self.buf += chunk
        line, self.buf = self.buf.split(b"\n", 1)
        reply = json.loads(line)
        if not reply.get("ok"):
            raise RuntimeError(f"{method} failed: {reply.get('error')}")
        return reply["result"]

    def execute(self, command, params=None):
        return self.call("engine.execute", {"command": command, "params": params or {}})

    def close(self):
        try:
            self.sock.close()
        except OSError:
            pass


if __name__ == "__main__":
    import sys

    client = Client()
    try:
        method = sys.argv[1] if len(sys.argv) > 1 else "window.list"
        args = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
        print(json.dumps(client.call(method, args), indent=2)[:4000])
    finally:
        client.close()
