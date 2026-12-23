#!/usr/bin/env python3
"""Input bridge for the Neko frame fallback.

Neko v3's web client sends input on its WebRTC data channel, so it cannot
accept input when WebRTC has no path to the phone. This daemon runs inside the
Neko rootfs and turns newline-delimited JSON commands into real XTest pointer
and keyboard events on Neko's Xvfb display (:99.0). Neko's Chromium receives
them exactly like a local mouse and keyboard.

Socket: $NEKO_INPUT_SOCKET (default /tmp/neko-input.sock).

Commands:
  {"type":"move","x":0-1279,"y":0-719}
  {"type":"down","x":..,"y":..,"button":1}
  {"type":"up","button":1}
  {"type":"click","x":..,"y":..,"button":1}
  {"type":"scroll","x":..,"y":..,"delta_y":120,"delta_x":0}
  {"type":"key","key":"Enter|Tab|Backspace|Escape|ctrl+v|..."}
  {"type":"type","text":"..."}
"""
import ctypes
import json
import os
import socket
import time

SOCKET = os.environ.get("NEKO_INPUT_SOCKET", "/tmp/neko-input.sock")
DISPLAY = os.environ.get("DISPLAY", ":99.0")
WIDTH, HEIGHT = 1280, 720

x11 = ctypes.CDLL("libX11.so.6")
xtst = ctypes.CDLL("libXtst.so.6")

x11.XOpenDisplay.restype = ctypes.c_void_p
x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
x11.XFlush.argtypes = [ctypes.c_void_p]
x11.XStringToKeysym.restype = ctypes.c_ulong
x11.XStringToKeysym.argtypes = [ctypes.c_char_p]
x11.XKeysymToKeycode.restype = ctypes.c_uint
x11.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
x11.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]

xtst.XTestFakeMotionEvent.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_ulong]
xtst.XTestFakeButtonEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong]
xtst.XTestFakeKeyEvent.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_int, ctypes.c_ulong]

display = x11.XOpenDisplay(DISPLAY.encode())
if not display:
    raise SystemExit("cannot open X display " + DISPLAY)

SHIFT = 0xFFE1
CONTROL = 0xFFE3
ALT = 0xFFE9
SUPER = 0xFFEB

KEY_NAMES = {
    "enter": "Return", "return": "Return", "tab": "Tab", "backspace": "BackSpace",
    "escape": "Escape", "esc": "Escape", "delete": "Delete", "del": "Delete",
    "arrowup": "Up", "arrowdown": "Down", "arrowleft": "Left", "arrowright": "Right",
    "up": "Up", "down": "Down", "left": "Left", "right": "Right",
    "home": "Home", "end": "End", "pageup": "Prior", "pagedown": "Next",
    "space": "space",
}

SHIFTED_SYMBOLS = {
    "!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "^": "6", "&": "7", "*": "8",
    "(": "9", ")": "0", "_": "minus", "+": "equal", "{": "bracketleft", "}": "bracketright",
    "|": "backslash", ":": "semicolon", '"': "apostrophe", "<": "comma", ">": "period",
    "?": "slash", "~": "grave",
}
PLAIN_SYMBOLS = {
    "-": "minus", "=": "equal", "[": "bracketleft", "]": "bracketright", "\\": "backslash",
    ";": "semicolon", "'": "apostrophe", ",": "comma", ".": "period", "/": "slash", "`": "grave",
    " ": "space",
}

def keycode(token):
    ks = x11.XStringToKeysym(token.encode())
    if not ks:
        return 0
    return int(x11.XKeysymToKeycode(display, ks))

def tap_keysym(token, shift=False, ctrl=False, alt=False):
    code = keycode(token)
    if not code:
        return False
    mods = []
    if ctrl:
        mods.append(keycode_num(CONTROL))
    if alt:
        mods.append(keycode_num(ALT))
    if shift:
        mods.append(keycode_num(SHIFT))
    for m in mods:
        xtst.XTestFakeKeyEvent(display, m, 1, 0)
    xtst.XTestFakeKeyEvent(display, code, 1, 0)
    xtst.XTestFakeKeyEvent(display, code, 0, 0)
    for m in reversed(mods):
        xtst.XTestFakeKeyEvent(display, m, 0, 0)
    x11.XFlush(display)
    return True

def keycode_num(keysym):
    return int(x11.XKeysymToKeycode(display, keysym))

def type_char(ch):
    if ch == "\n" or ch == "\r":
        tap_keysym("Return")
        return True
    if ch == "\t":
        tap_keysym("Tab")
        return True
    if "a" <= ch <= "z" or "0" <= ch <= "9":
        return tap_keysym(ch)
    if "A" <= ch <= "Z":
        return tap_keysym(ch.lower(), shift=True)
    if ch in SHIFTED_SYMBOLS:
        return tap_keysym(SHIFTED_SYMBOLS[ch], shift=True)
    if ch in PLAIN_SYMBOLS:
        return tap_keysym(PLAIN_SYMBOLS[ch])
    return False

def type_text(text):
    count = 0
    for ch in text[:512]:
        if type_char(ch):
            count += 1
            time.sleep(0.012)
    return count

def clamp(v, lo, hi):
    try:
        n = int(round(float(v)))
    except (TypeError, ValueError):
        n = lo
    return max(lo, min(hi, n))

def move(x, y):
    xtst.XTestFakeMotionEvent(display, -1, clamp(x, 0, WIDTH - 1), clamp(y, 0, HEIGHT - 1), 0)
    x11.XFlush(display)

def button(number, down):
    xtst.XTestFakeButtonEvent(display, clamp(number, 1, 9), 1 if down else 0, 0)
    x11.XFlush(display)

def handle(cmd):
    kind = cmd.get("type")
    if kind == "move":
        move(cmd.get("x"), cmd.get("y"))
        return {"ok": True}
    if kind == "down":
        move(cmd.get("x"), cmd.get("y"))
        button(cmd.get("button", 1), True)
        return {"ok": True}
    if kind == "up":
        button(cmd.get("button", 1), False)
        return {"ok": True}
    if kind == "click":
        move(cmd.get("x"), cmd.get("y"))
        b = cmd.get("button", 1)
        button(b, True)
        time.sleep(0.02)
        button(b, False)
        return {"ok": True}
    if kind == "scroll":
        move(cmd.get("x"), cmd.get("y"))
        vertical = int(round(float(cmd.get("delta_y", 0)) / 100.0))
        horizontal = int(round(float(cmd.get("delta_x", 0)) / 100.0))
        vertical = max(-8, min(8, vertical))
        horizontal = max(-8, min(8, horizontal))
        if vertical == 0 and float(cmd.get("delta_y", 0)) != 0:
            vertical = 1 if float(cmd.get("delta_y", 0)) > 0 else -1
        for _ in range(abs(vertical)):
            b = 5 if vertical > 0 else 4
            button(b, True)
            button(b, False)
        for _ in range(abs(horizontal)):
            b = 7 if horizontal > 0 else 6
            button(b, True)
            button(b, False)
        return {"ok": True}
    if kind == "key":
        raw = str(cmd.get("key", ""))
        parts = raw.split("+") if "+" in raw and len(raw) > 1 else [raw]
        key = parts[-1]
        mods = [p.lower() for p in parts[:-1]]
        token = KEY_NAMES.get(key.lower(), key if len(key) == 1 else KEY_NAMES.get(key.lower(), key))
        ok = tap_keysym(token, shift=("shift" in mods), ctrl=("ctrl" in mods or "control" in mods), alt=("alt" in mods))
        return {"ok": bool(ok)}
    if kind == "type":
        text = str(cmd.get("text", ""))
        n = type_text(text)
        return {"ok": True, "count": n}
    return {"ok": False, "error": "unknown input type"}

try:
    os.unlink(SOCKET)
except FileNotFoundError:
    pass
server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
server.bind(SOCKET)
os.chmod(SOCKET, 0o666)
server.listen(16)
print("neko-input-daemon listening on " + SOCKET, flush=True)

while True:
    conn, _ = server.accept()
    try:
        conn.settimeout(5)
        data = b""
        while b"\n" not in data and len(data) < 16384:
            chunk = conn.recv(4096)
            if not chunk:
                break
            data += chunk
        if data.strip():
            try:
                result = handle(json.loads(data.split(b"\n", 1)[0].decode("utf-8", "replace")))
            except Exception as error:  # keep the bridge alive on bad input
                result = {"ok": False, "error": str(error)}
            conn.sendall((json.dumps(result) + "\n").encode())
    except Exception:
        pass
    finally:
        conn.close()
