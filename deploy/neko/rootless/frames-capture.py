#!/usr/bin/env python3
"""Capture Neko's X display (:99.0) to raw BGRA frames for the low-rate fallback.

Run inside the Neko rootfs/proot with the image's python3 (libX11 is present).
Writes /tmp/neko-frames/frame.bgra atomically about 1.4 times a second; the
frames-publish.mjs process turns each raw frame into frame.jpg with sharp.
"""
import ctypes
import os
import time

WIDTH, HEIGHT = 1280, 720
OUT_DIR = os.environ.get("NEKO_FRAME_DIR", "/tmp/neko-frames")
OUT = os.path.join(OUT_DIR, "frame.bgra")
TMP = OUT + ".tmp"
INTERVAL = float(os.environ.get("NEKO_FRAME_INTERVAL", "0.7"))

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
        with open(TMP, "wb") as f:
            f.write(buf)
        os.replace(TMP, OUT)
        x11.XDestroyImage(img)
    next_t += INTERVAL
    sleep = next_t - time.monotonic()
    if sleep > 0:
        time.sleep(sleep)
    else:
        next_t = time.monotonic()
