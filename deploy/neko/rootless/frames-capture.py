#!/usr/bin/env python3
"""Capture Neko's X display (:99.0) to raw BGRA frames for the phone stream.

Run inside the Neko rootfs/proot with the image's python3 (libX11 is present).
Captures up to 20 times a second; writes /tmp/neko-frames/frame.bgra only when
the screen changed (fast CRC32 comparison), so idle time costs no encode.
frames-publish.mjs turns each new raw frame into a 960x540 JPEG.
"""
import ctypes
import os
import time
import zlib

WIDTH, HEIGHT = 1280, 720
OUT_DIR = os.environ.get("NEKO_FRAME_DIR", "/tmp/neko-frames")
OUT = os.path.join(OUT_DIR, "frame.bgra")
TMP = OUT + ".tmp"
INTERVAL = float(os.environ.get("NEKO_FRAME_INTERVAL", "0.05"))

os.makedirs(OUT_DIR, exist_ok=True)
x11 = ctypes.CDLL("libX11.so.6")
x11.XOpenDisplay.restype = ctypes.c_void_p
x11.XDefaultRootWindow.restype = ctypes.c_ulong
x11.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
x11.XGetImage.restype = ctypes.c_void_p
x11.XGetImage.argtypes = [ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_int,
                          ctypes.c_uint, ctypes.c_uint, ctypes.c_ulong, ctypes.c_int]
x11.XDestroyImage.argtypes = [ctypes.c_void_p]

display = x11.XOpenDisplay(os.environ.get("DISPLAY", ":99.0").encode())
if not display:
    raise SystemExit("cannot open X display")
root = x11.XDefaultRootWindow(display)
next_t = time.monotonic()
last_hash = None
while True:
    img = x11.XGetImage(display, root, 0, 0, WIDTH, HEIGHT, 0xFFFFFFFF, 2)
    if img:
        # XImage: width,height,xoffset,format (4 ints), then char *data (8 bytes on x86_64),
        # then byte_order, bitmap_unit, bitmap_bit_order, bitmap_pad, depth, bytes_per_line,
        # bits_per_pixel. Xvfb here is 32bpp BGRX, 5120 bytes per row.
        data_ptr = ctypes.c_void_p.from_address(img + 16).value
        bpl = ctypes.c_int.from_address(img + 44).value
        nbytes = bpl * HEIGHT
        buf = (ctypes.c_char * nbytes).from_address(data_ptr)
        raw = bytes(buf)
        x11.XDestroyImage(img)
        digest = zlib.crc32(raw) & 0xFFFFFFFF
        if digest != last_hash:
            last_hash = digest
            with open(TMP, "wb") as f:
                f.write(raw)
            os.replace(TMP, OUT)
    next_t += INTERVAL
    sleep = next_t - time.monotonic()
    if sleep > 0:
        time.sleep(sleep)
    else:
        next_t = time.monotonic()
