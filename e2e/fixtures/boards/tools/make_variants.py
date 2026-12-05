"""Synthetic phone-photo variants of the three real board fixtures (Chênh e2e OCR test data).

These are SYNTHETIC distortions of the existing fixtures, not photos taken in a shop or of a real screen.
Every price in the output is the base fixture's own pixels, only warped / blurred / overlaid; nothing is redrawn.

Usage:  python -I make_variants.py [BASE_DIR] [OUT_DIR]
  BASE_DIR and OUT_DIR default to e2e/fixtures/boards (the folder above this script).

Reproducible: fixed SEED, numpy default_rng per (base, variant), Pillow 12 + numpy 2.

Variant A "monitor" (photo of a computer screen):
  1. scale the base so its width is 1500 px (LANCZOS) inside an 1800 px wide landscape frame (3:2, or taller if needed)
  2. brightness gradient on the screen: x1.04 at the top-left falling to x0.80 at the bottom-right
  3. keystone warp (PERSPECTIVE): top edge 9 % narrower than the bottom (4.5 % each side), right edge 6 % shorter
     than the left (about 8 degrees of camera tilt / yaw); a near-black bezel 18 px around it
  4. dark surround (wall/desk), vertical gradient (40,38,36) -> (18,18,20)
  5. faint moire: product of 2.9 px scanlines and a 7.3 px grating at 12 degrees, amplitude 3.5 %, plus every 3rd row
     darkened 2.5 %, only on the screen
  6. soft vignette over the whole frame (corners x0.85)
  7. GaussianBlur radius 1.0, then JPEG quality 80 round trip, saved as PNG

Variant B "tilted-glare" (tilted shot with lamp glare):
  1. pad 40 px with a light background (236,234,229), rotate 3-5 degrees (seeded angle and sign), expand, same fill
  2. strong soft glare blob (Gaussian, peak alpha 0.60, warm white) over a non-price area of the board
  3. milder glare blob (peak alpha 0.30) overlapping part of one price column
  4. Gaussian noise sigma 5 (per channel)
  5. JPEG quality 70 round trip, saved as PNG
  No scaling in B (the base's resolution is kept).
"""
import io
import math
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

SEED = 20261205

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_BASE = os.path.dirname(HERE)  # e2e/fixtures/boards

# Glare centres and radii are in base-image pixels (before rotation). "strong" sits on a non-price area,
# "mild" overlaps part of one price column.
BASES = [
    {
        "file": "sjc-web-2026-12-05.png",
        # strong: the empty right part of the row-name column (x ~850-1060), between rows 3-7
        "strong": (930, 420, 200),
        # mild: lower part of the MUA column (rows NU TRANG 68% .. 58,3%)
        "mild": (1280, 760, 150),
    },
    {
        "file": "btmc-table-2026-12-05-1000.png",
        # strong: the gap between the tables and the silver table's (covered) brand column
        "strong": (640, 250, 110),
        # mild: gold table "Ban ra" column, rows DONG XU / QUA MUNG
        "mild": (520, 330, 80),
    },
    {
        "file": "btmc-today-2026-12-05-114502.png",
        # strong: over the title "BTMC HOM NAY" (not a price; the update line below stays clear)
        "strong": (420, 30, 150),
        # mild: the lower BAN RA price (137.700)
        "mild": (650, 365, 95),
    },
]


def jpeg_roundtrip(img, quality):
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality, subsampling=2)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def perspective_coeffs(dst, src):
    """Coefficients for Image.transform(PERSPECTIVE): maps output points dst[i] to input points src[i]."""
    a = []
    b = []
    for (x, y), (u, v) in zip(dst, src):
        a.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        a.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        b += [u, v]
    return np.linalg.solve(np.array(a, dtype=float), np.array(b, dtype=float)).tolist()


def quad_mask(size, quad):
    from PIL import ImageDraw

    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).polygon(quad, fill=255)
    return m


def make_monitor(base, rng):
    frame_w = 1800
    content_w = 1500
    s = content_w / base.width
    content_h = round(base.height * s)
    screen = base.resize((content_w, content_h), Image.LANCZOS)

    # 2. brightness gradient on the screen
    yy, xx = np.mgrid[0:content_h, 0:content_w].astype(np.float32)
    t = (xx / content_w + yy / content_h) / 2.0
    gain = 1.04 - 0.24 * t
    arr = np.asarray(screen, dtype=np.float32) * gain[..., None]
    screen = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    frame_h = max(round(frame_w * 2 / 3), content_h + 300)
    ox = (frame_w - content_w) // 2 + int(rng.integers(-20, 21))
    oy = (frame_h - content_h) // 2 + int(rng.integers(-20, 21))

    # 3. keystone: top edge 9 % narrower, right edge 6 % shorter
    inset_x = 0.045 * content_w
    inset_r = 0.03 * content_h
    tl = (ox + inset_x, oy)
    tr = (ox + content_w - inset_x, oy + inset_r)
    br = (ox + content_w, oy + content_h - inset_r)
    bl = (ox, oy + content_h)
    dst = [tl, tr, br, bl]
    src = [(0, 0), (content_w, 0), (content_w, content_h), (0, content_h)]
    coeffs = perspective_coeffs(dst, src)
    warped = screen.transform((frame_w, frame_h), Image.PERSPECTIVE, coeffs, Image.BICUBIC)
    smask = quad_mask((frame_w, frame_h), dst)

    # 4. dark surround with a vertical gradient, bezel
    gy = np.linspace(0, 1, frame_h, dtype=np.float32)[:, None, None]
    top = np.array([40, 38, 36], dtype=np.float32)
    bot = np.array([18, 18, 20], dtype=np.float32)
    bg = np.broadcast_to(top + (bot - top) * gy, (frame_h, frame_w, 3)).copy()
    frame = Image.fromarray(bg.astype(np.uint8))
    bez = 18
    bezel = [(tl[0] - bez, tl[1] - bez), (tr[0] + bez, tr[1] - bez), (br[0] + bez, br[1] + bez), (bl[0] - bez, bl[1] + bez)]
    frame.paste((12, 12, 14), mask=quad_mask((frame_w, frame_h), bezel))
    frame.paste(warped, mask=smask)

    # 5. faint moire + scanlines, screen only
    fy, fx = np.mgrid[0:frame_h, 0:frame_w].astype(np.float32)
    ang = math.radians(12)
    moire = np.sin(2 * math.pi * fy / 2.9) * np.sin(2 * math.pi * (fx * math.cos(ang) + fy * math.sin(ang)) / 7.3)
    pat = 1.0 + 0.035 * moire
    pat[(np.arange(frame_h) % 3 == 0)] *= 0.975
    m = np.asarray(smask, dtype=np.float32)[..., None] / 255.0
    arr = np.asarray(frame, dtype=np.float32)
    arr = arr * (1 - m) + arr * pat[..., None] * m

    # 6. vignette
    cx, cy = frame_w / 2, frame_h / 2
    r = np.sqrt(((fx - cx) / cx) ** 2 + ((fy - cy) / cy) ** 2) / math.sqrt(2)
    arr *= (1.0 - 0.15 * r**2)[..., None]
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

    # 7. blur, JPEG q80
    out = out.filter(ImageFilter.GaussianBlur(1.0))
    return jpeg_roundtrip(out, 80)


def glare(arr, cx, cy, radius, peak, colour=(255, 252, 244)):
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    a = peak * np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * (radius / 1.6) ** 2)))
    c = np.array(colour, dtype=np.float32)
    return arr * (1 - a[..., None]) + c * a[..., None]


def make_tilt(base, cfg, rng):
    fill = (236, 234, 229)
    pad = 40
    padded = Image.new("RGB", (base.width + 2 * pad, base.height + 2 * pad), fill)
    padded.paste(base, (pad, pad))
    angle = float(rng.uniform(3.0, 5.0)) * (1 if rng.integers(0, 2) else -1)
    rot = padded.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=fill)

    a = math.radians(angle)
    pcx, pcy = padded.width / 2, padded.height / 2
    rcx, rcy = rot.width / 2, rot.height / 2

    def map_pt(x, y):
        dx, dy = x + pad - pcx, y + pad - pcy
        return rcx + dx * math.cos(a) + dy * math.sin(a), rcy - dx * math.sin(a) + dy * math.cos(a)

    arr = np.asarray(rot, dtype=np.float32)
    sx, sy, sr = cfg["strong"]
    mx, my, mr = cfg["mild"]
    arr = glare(arr, *map_pt(sx, sy), sr, 0.60)
    arr = glare(arr, *map_pt(mx, my), mr, 0.30)
    arr = arr + rng.normal(0, 5.0, arr.shape).astype(np.float32)
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    return jpeg_roundtrip(out, 70), angle


def main():
    base_dir = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_BASE
    out_dir = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_BASE
    for i, cfg in enumerate(BASES):
        base = Image.open(os.path.join(base_dir, cfg["file"])).convert("RGB")
        stem = cfg["file"][:-4]
        mon = make_monitor(base, np.random.default_rng([SEED, i, 0]))
        p = os.path.join(out_dir, stem + "-synth-monitor.png")
        mon.save(p, optimize=True)
        print(p, mon.size)
        tilt, angle = make_tilt(base, cfg, np.random.default_rng([SEED, i, 1]))
        p = os.path.join(out_dir, stem + "-synth-tilt.png")
        tilt.save(p, optimize=True)
        print(p, tilt.size, "angle %.2f" % angle)


if __name__ == "__main__":
    main()
