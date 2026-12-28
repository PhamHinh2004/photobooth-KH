import os
import sys
import math
import subprocess
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

# ==============================
# CONFIG
# ==============================
W, H = 1920, 1080
FPS = 30
OUT_PATH = r"D:\PhamV.Hinh\photobooth-KH\docs\demo-auto-punch-frame-flow.mp4"
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

FONT_REG = r"C:\Windows\Fonts\segoeui.ttf"
FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_SEMI = r"C:\Windows\Fonts\segoeuisl.ttf"
FONT_MONO = r"C:\Windows\Fonts\consola.ttf"
FONT_MONO_B = r"C:\Windows\Fonts\consolab.ttf"

_FONT_CACHE = {}
def font(size, style="reg"):
    key = (size, style)
    if key not in _FONT_CACHE:
        path = {
            "reg": FONT_REG,
            "bold": FONT_BOLD,
            "semi": FONT_SEMI,
            "mono": FONT_MONO,
            "monob": FONT_MONO_B,
        }.get(style, FONT_REG)
        _FONT_CACHE[key] = ImageFont.truetype(path, size)
    return _FONT_CACHE[key]

# Colors
C_BG_TOP = (10, 15, 30)
C_BG_BOT = (15, 23, 42)
C_CARD = (19, 28, 49)
C_CARD_BORDER = (40, 54, 82)
C_PRIMARY = (233, 69, 96)      # #e94560 KH BOOTH pink-red
C_CYAN = (56, 189, 248)        # #38bdf8
C_EMERALD = (16, 185, 129)     # #10b981
C_AMBER = (245, 158, 11)       # #f59e0b
C_VIOLET = (167, 139, 250)     # #a78bfa
C_RED = (239, 68, 68)          # #ef4444
C_TEXT = (241, 245, 249)
C_MUTED = (148, 163, 184)
C_DIM = (100, 116, 139)

# ==============================
# EASING & DRAW HELPERS
# ==============================
def clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))

def ease_out_cubic(t):
    t = clamp(t)
    return 1.0 - (1.0 - t) ** 3

def ease_in_out_cubic(t):
    t = clamp(t)
    return 4*t*t*t if t < 0.5 else 1 - ((-2*t + 2) ** 3) / 2

def lerp(a, b, t):
    return a + (b - a) * clamp(t)

def lerp_color(c1, c2, t):
    t = clamp(t)
    return tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(len(c1)))

def draw_rounded_rect(draw, xy, radius, fill=None, outline=None, width=1):
    draw.rounded_rectangle(xy, radius=radius, fill=fill, outline=outline, width=width)

def draw_pill(draw, x, y, text, fnt, bg, fg=(255,255,255), pad_x=16, pad_y=6, outline=None):
    bbox = draw.textbbox((0, 0), text, font=fnt)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    w, h = tw + pad_x * 2, th + pad_y * 2
    draw.rounded_rectangle((x, y, x + w, y + h), radius=h // 2, fill=bg, outline=outline, width=1 if outline else 0)
    draw.text((x + pad_x, y + pad_y - bbox[1]), text, font=fnt, fill=fg)
    return w, h

def draw_wrapped(draw, x, y, text, fnt, fill, max_w, line_gap=8):
    words = text.split(" ")
    lines = []
    cur = ""
    for w_str in words:
        test = (cur + " " + w_str).strip()
        bw = draw.textbbox((0, 0), test, font=fnt)[2]
        if bw <= max_w or not cur:
            cur = test
        else:
            lines.append(cur)
            cur = w_str
    if cur:
        lines.append(cur)
    cy = y
    for ln in lines:
        bbox = draw.textbbox((0, 0), ln, font=fnt)
        draw.text((x, cy), ln, font=fnt, fill=fill)
        cy += (bbox[3] - bbox[1]) + line_gap
    return cy

def make_checkerboard(w, h, cell=14):
    yy, xx = np.indices((h, w))
    pat = ((xx // cell) + (yy // cell)) % 2
    arr = np.where(pat[..., None] == 0, np.array([34, 46, 68], dtype=np.uint8), np.array([22, 31, 48], dtype=np.uint8))
    return Image.fromarray(arr, mode="RGB")

# ==============================
# SYNTHETIC REALISTIC 2x2 FRAME & REAL ALGORITHM EXECUTION
# ==============================
FW, FH = 600, 750

def build_synthetic_frame_and_assets():
    yy = np.linspace(0, 1, FH)[:, None]
    xx = np.linspace(0, 1, FW)[None, :]
    r = (48 + 58 * yy + 32 * xx).clip(0, 255).astype(np.uint8)
    g = (32 + 24 * yy + 48 * (1 - xx)).clip(0, 255).astype(np.uint8)
    b = (86 + 62 * (1 - yy) + 52 * xx).clip(0, 255).astype(np.uint8)
    bg_arr = np.stack([r, g, b, np.full((FH, FW), 255, dtype=np.uint8)], axis=-1)
    img = Image.fromarray(bg_arr, mode="RGBA")
    dr = ImageDraw.Draw(img)

    # Outer border decoration
    dr.rounded_rectangle((12, 12, FW - 12, FH - 12), radius=24, outline=(244, 114, 182, 255), width=3)

    # Top title banner
    dr.text((FW // 2, 32), "KH BOOTH  •  SWEET 2026", font=font(24, "bold"), fill=(254, 240, 245, 255), anchor="mt")

    # White corner triangle TOUCHING outer border (demonstrates ignoreTouchingBorder)
    dr.polygon([(0, 0), (88, 0), (0, 88)], fill=(252, 252, 252, 255))

    # 4 white slots (2x2 grid)
    slots_true = [
        (42, 86, 246, 260),    # #1 top-left
        (312, 86, 246, 260),   # #2 top-right
        (42, 370, 246, 260),   # #3 bottom-left
        (312, 370, 246, 260),  # #4 bottom-right
    ]

    for (sx, sy, sw, sh) in slots_true:
        # Dark border around hole (luminance ~40 -> stops Edge Expansion!)
        dr.rounded_rectangle((sx - 6, sy - 6, sx + sw + 6, sy + sh + 6), radius=14, fill=(38, 28, 62, 255))
        # Bright anti-aliasing halo (luminance ~198 -> cleaned by Edge Expansion!)
        dr.rounded_rectangle((sx - 2, sy - 2, sx + sw + 2, sy + sh + 2), radius=10, fill=(204, 198, 212, 255))
        # Solid white hole
        dr.rounded_rectangle((sx, sy, sx + sw, sy + sh), radius=8, fill=(255, 255, 255, 255))

    # Thin white bridge leaking out of Slot #2 bottom edge (cut cleanly by Morphological Opening!)
    dr.rectangle((428, 344, 434, 366), fill=(255, 255, 255, 255))
    dr.ellipse((420, 356, 442, 368), fill=(255, 255, 255, 255))

    # Decorative star sticker overlapping top-right corner of Slot #2 (protected & triggers <90% warning)
    cx, cy = 532, 114
    pts = []
    for k in range(10):
        ang = -math.pi / 2 + k * math.pi / 5
        rad = 44 if k % 2 == 0 else 21
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    dr.polygon(pts, fill=(251, 191, 36, 255), outline=(233, 69, 96, 255))
    dr.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=(233, 69, 96, 255))

    # Tiny decorative white sparkle dot near bottom (< 0.5% area -> filtered by minAreaRatio)
    dr.ellipse((110, 668, 148, 706), fill=(255, 255, 255, 255))

    # Bottom branding
    dr.text((FW // 2, 686), "MEMORIES CAPTURED", font=font(20, "bold"), fill=(226, 232, 240, 255), anchor="mm")
    dr.text((FW // 2, 714), "1000 × 1250 px  •  2×2 Layout", font=font(14, "mono"), fill=(148, 163, 184, 255), anchor="mm")

    rgba = np.array(img, dtype=np.uint8)

    # ---- RUN ACTUAL ALGORITHM STEPS ----
    tol = 50
    is_hole = (
        (rgba[:, :, 3] >= 200)
        & (np.abs(rgba[:, :, 0].astype(np.int16) - 255) <= tol)
        & (np.abs(rgba[:, :, 1].astype(np.int16) - 255) <= tol)
        & (np.abs(rgba[:, :, 2].astype(np.int16) - 255) <= tol)
    ).astype(np.uint8)

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(is_hole, connectivity=4)
    total_px = FW * FH
    min_area = 0.005 * total_px

    valid_ids = []
    rejected_small_ids = []
    rejected_border_ids = []
    for lid in range(1, num_labels):
        x, y, rw, rh, area = stats[lid]
        touches = (x == 0 or y == 0 or x + rw >= FW or y + rh >= FH)
        if area < min_area:
            if area > 120:
                rejected_small_ids.append((lid, int(x), int(y), int(rw), int(rh), int(area)))
            continue
        if touches:
            rejected_border_ids.append((lid, int(x), int(y), int(rw), int(rh), int(area)))
            continue
        valid_ids.append(lid)

    raw_mask = np.isin(labels, valid_ids).astype(np.uint8)

    # Morphological Opening (separable square r=4)
    r_open = 4
    k_open = np.ones((2 * r_open + 1, 2 * r_open + 1), dtype=np.uint8)
    eroded_mask = cv2.erode(raw_mask, k_open)
    opened_mask = cv2.dilate(eroded_mask, k_open)

    detected_slots = []
    for lid in valid_ids:
        ys, xs = np.where((opened_mask == 1) & (labels == lid))
        if len(xs) == 0:
            continue
        x0, x1 = int(xs.min()), int(xs.max())
        y0, y1 = int(ys.min()), int(ys.max())
        sw, sh = x1 - x0 + 1, y1 - y0 + 1
        fill_ratio = len(xs) / float(sw * sh)
        detected_slots.append({"id": lid, "x": x0, "y": y0, "w": sw, "h": sh, "fill": fill_ratio})

    detected_slots.sort(key=lambda s: (round((s["y"] + s["h"] / 2) / 140), s["x"]))

    # Edge Expansion (3 steps, luminance >= 165)
    lum = 0.299 * rgba[:, :, 0] + 0.587 * rgba[:, :, 1] + 0.114 * rgba[:, :, 2]
    is_cand = (rgba[:, :, 3] < 50) | (lum >= 165)
    k4 = np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=np.uint8)

    expand_steps = [opened_mask.copy()]
    cur_m = opened_mask.copy()
    for _ in range(3):
        dil = cv2.dilate(cur_m, k4)
        cur_m = np.where((cur_m == 1) | ((dil == 1) & is_cand), 1, 0).astype(np.uint8)
        expand_steps.append(cur_m.copy())

    final_mask = expand_steps[-1]

    punched_rgba = rgba.copy()
    punched_rgba[final_mask == 1, 3] = 0
    punched_img = Image.fromarray(punched_rgba, mode="RGBA")

    # 4 illustrated sample portrait photos
    sample_photos = []
    palettes = [
        ((253, 164, 175), (244, 63, 94), (67, 56, 202), "Pose #1"),
        ((147, 197, 253), (59, 130, 246), (219, 39, 119), "Pose #2"),
        ((167, 243, 208), (16, 185, 129), (124, 58, 237), "Pose #3"),
        ((253, 230, 138), (245, 158, 11), (233, 69, 96), "Pose #4"),
    ]
    for idx_p, (bg1, bg2, shirt, tag) in enumerate(palettes):
        pw, ph = 260, 280
        py = np.linspace(0, 1, ph)[:, None]
        p_arr = np.zeros((ph, pw, 3), dtype=np.uint8)
        for ch in range(3):
            p_arr[:, :, ch] = (bg1[ch] * (1 - py) + bg2[ch] * py).astype(np.uint8)
        p_im = Image.fromarray(p_arr, mode="RGB")
        pd = ImageDraw.Draw(p_im)
        for bx, by, br in [(40, 48, 26), (220, 62, 34), (200, 210, 28), (52, 220, 22)]:
            pd.ellipse((bx - br, by - br, bx + br, by + br), fill=lerp_color(bg1, (255,255,255), 0.45))
        pd.pieslice((36, 178, 224, 340), 180, 360, fill=shirt)
        pd.rectangle((112, 155, 148, 192), fill=(252, 213, 188))
        pd.ellipse((72, 54, 188, 174), fill=(38, 30, 48))
        pd.ellipse((86, 74, 174, 166), fill=(255, 224, 202))
        pd.ellipse((94, 124, 112, 136), fill=(251, 146, 160))
        pd.ellipse((148, 124, 166, 136), fill=(251, 146, 160))
        if idx_p % 2 == 0:
            pd.ellipse((106, 108, 116, 120), fill=(30, 27, 46))
            pd.ellipse((144, 108, 154, 120), fill=(30, 27, 46))
        else:
            pd.arc((104, 108, 118, 122), 180, 360, fill=(30, 27, 46), width=3)
            pd.ellipse((144, 108, 154, 120), fill=(30, 27, 46))
        pd.arc((114, 124, 146, 148), 15, 165, fill=(190, 52, 85), width=3)
        pd.pieslice((80, 62, 180, 122), 195, 345, fill=(38, 30, 48))
        pd.rounded_rectangle((14, 232, 112, 264), radius=12, fill=(15, 23, 42))
        pd.text((63, 248), tag, font=font(14, "bold"), fill=(255, 255, 255), anchor="mm")
        sample_photos.append(p_im)

    return {
        "orig_img": img,
        "rgba": rgba,
        "labels": labels,
        "valid_ids": valid_ids,
        "rejected_small": rejected_small_ids,
        "rejected_border": rejected_border_ids,
        "raw_mask": raw_mask,
        "eroded_mask": eroded_mask,
        "opened_mask": opened_mask,
        "expand_steps": expand_steps,
        "final_mask": final_mask,
        "punched_img": punched_img,
        "slots": detected_slots,
        "sample_photos": sample_photos,
    }

ASSETS = build_synthetic_frame_and_assets()
CHECKER_FRAME = make_checkerboard(FW, FH, cell=14)

def make_base_bg():
    yy = np.linspace(0, 1, H)[:, None]
    arr = np.zeros((H, W, 3), dtype=np.uint8)
    for c in range(3):
        arr[:, :, c] = (C_BG_TOP[c] * (1 - yy) + C_BG_BOT[c] * yy).astype(np.uint8)
    im = Image.fromarray(arr, mode="RGB")
    dr = ImageDraw.Draw(im)
    for gx in range(32, W, 48):
        for gy in range(96, H - 72, 48):
            dr.point((gx, gy), fill=(30, 41, 59))
    return im

BASE_BG = make_base_bg()

# ==============================
# CHROME: HEADER, STEPPER & FOOTER
# ==============================
STEP_NAMES = [
    "1. Nạp RGBA",
    "2. Alpha/Color",
    "3. Flood-Fill",
    "4. Làm sạch",
    "5. Đục & PNG",
    "6. Hậu kiểm",
    "7. Sharp & R2",
]

def draw_chrome(im, active_step, subtitle, scene_badge="", progress_all=0.0):
    dr = ImageDraw.Draw(im)
    dr.rectangle((0, 0, W, 86), fill=(11, 17, 32))
    dr.line((0, 86, W, 86), fill=(30, 41, 59), width=2)

    draw_rounded_rect(dr, (36, 18, 86, 68), 14, fill=C_PRIMARY)
    dr.text((61, 43), "KH", font=font(20, "bold"), fill=(255, 255, 255), anchor="mm")
    dr.text((102, 20), "ADMIN FRAME IMPORT", font=font(20, "bold"), fill=C_TEXT)
    dr.text((102, 47), "Quy trình Tự động Đục lỗ Khung ảnh (Client CV + Server Sharp)", font=font(14, "reg"), fill=C_MUTED)

    sx = 700
    for idx, label in enumerate(STEP_NAMES, start=1):
        is_done = active_step > idx
        is_cur = active_step == idx
        bg = C_PRIMARY if is_cur else ((16, 86, 70) if is_done else (24, 34, 56))
        fg = (255, 255, 255) if (is_cur or is_done) else C_DIM
        outline = (255, 130, 152) if is_cur else ((16, 185, 129) if is_done else (42, 56, 84))
        pw, _ = draw_pill(dr, sx, 25, label, font(14, "bold" if is_cur else "reg"), bg, fg, pad_x=14, pad_y=8, outline=outline)
        sx += pw + 10

    dr.rectangle((0, H - 70, W, H), fill=(11, 17, 32))
    dr.line((0, H - 70, W, H - 70), fill=(30, 41, 59), width=2)
    dr.rectangle((0, H - 4, int(W * clamp(progress_all)), H), fill=C_PRIMARY)

    if scene_badge:
        bw, _ = draw_pill(dr, 40, H - 52, scene_badge, font(14, "bold"), (30, 41, 59), C_CYAN, pad_x=14, pad_y=6, outline=C_CYAN)
        dr.text((40 + bw + 18, H - 36), subtitle, font=font(20, "semi"), fill=C_TEXT, anchor="lm")
    else:
        dr.text((40, H - 36), subtitle, font=font(20, "semi"), fill=C_TEXT, anchor="lm")

def draw_stage_frame(im, dr, x0=44, y0=108, w=990, h=880, title="KHUNG LÀM VIỆC CANVAS (1000 × 1250 px)", badge=None):
    draw_rounded_rect(dr, (x0, y0, x0 + w, y0 + h), 20, fill=(14, 21, 38), outline=C_CARD_BORDER, width=2)
    dr.rounded_rectangle((x0, y0, x0 + w, y0 + 52), radius=20, fill=(20, 29, 50))
    dr.rectangle((x0, y0 + 30, x0 + w, y0 + 52), fill=(20, 29, 50))
    dr.line((x0, y0 + 52, x0 + w, y0 + 52), fill=C_CARD_BORDER, width=1)
    for di, dc in enumerate([(239, 68, 68), (245, 158, 11), (16, 185, 129)]):
        dr.ellipse((x0 + 20 + di * 20, y0 + 20, x0 + 32 + di * 20, y0 + 32), fill=dc)
    dr.text((x0 + 92, y0 + 26), title, font=font(15, "bold"), fill=C_MUTED, anchor="lm")
    if badge:
        b_text, b_bg, b_fg = badge
        tw = dr.textbbox((0, 0), b_text, font=font(13, "bold"))[2]
        draw_pill(dr, x0 + w - tw - 44, y0 + 12, b_text, font(13, "bold"), b_bg, b_fg, pad_x=14, pad_y=5)
    return (x0, y0 + 52, w, h - 52)

def draw_inspector_panel(dr, x0=1060, y0=108, w=816, h=880, phase_tag="", heading=""):
    draw_rounded_rect(dr, (x0, y0, x0 + w, y0 + h), 20, fill=C_CARD, outline=C_CARD_BORDER, width=2)
    cy = y0 + 28
    if phase_tag:
        _, ph = draw_pill(dr, x0 + 28, cy, phase_tag, font(14, "bold"), (45, 22, 42), C_PRIMARY, pad_x=14, pad_y=6, outline=C_PRIMARY)
        cy += ph + 14
    if heading:
        cy = draw_wrapped(dr, x0 + 28, cy, heading, font(30, "bold"), C_TEXT, w - 56, line_gap=6)
        cy += 10
        dr.line((x0 + 28, cy, x0 + w - 28, cy), fill=C_CARD_BORDER, width=1)
        cy += 22
    return (x0 + 28, cy, w - 56)

def paste_frame_on_stage(im, frame_img, stage_rect, scale=1.0, offset_x=0, offset_y=0, show_checker=False):
    sx, sy, sw, sh = stage_rect
    tw, th = int(FW * scale), int(FH * scale)
    px = sx + (sw - tw) // 2 + int(offset_x)
    py = sy + (sh - th) // 2 + int(offset_y)
    dr = ImageDraw.Draw(im)
    draw_rounded_rect(dr, (px + 8, py + 10, px + tw + 8, py + th + 10), 12, fill=(5, 9, 18))
    if show_checker:
        ck = CHECKER_FRAME.resize((tw, th), Image.NEAREST)
        im.paste(ck, (px, py))
    f_res = frame_img.resize((tw, th), Image.LANCZOS) if (tw != FW or th != FH) else frame_img
    if f_res.mode == "RGBA":
        im.paste(f_res, (px, py), f_res)
    else:
        im.paste(f_res, (px, py))
    dr.rectangle((px, py, px + tw, py + th), outline=(71, 85, 105), width=2)
    return (px, py, tw, th, scale)

def overlay_mask_tint(base_rgba, mask_bin, color_rgb, alpha_val=150):
    out = base_rgba.copy()
    m = mask_bin.astype(bool)
    a = alpha_val / 255.0
    for c in range(3):
        out[m, c] = (out[m, c] * (1 - a) + color_rgb[c] * a).astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")

def draw_metric_card(dr, x, y, w, h, label, value, accent=C_CYAN, sub=""):
    draw_rounded_rect(dr, (x, y, x + w, y + h), 14, fill=(13, 20, 36), outline=(38, 52, 78), width=1)
    dr.rectangle((x, y + 12, x + 5, y + h - 12), fill=accent)
    dr.text((x + 18, y + 14), label, font=font(14, "bold"), fill=C_MUTED)
    dr.text((x + 18, y + 40), value, font=font(24, "bold"), fill=accent)
    if sub:
        dr.text((x + 18, y + 74), sub, font=font(13, "reg"), fill=C_DIM)

def draw_check_row(dr, x, y, w, title, desc, status="pending"):
    colors = {
        "pending": ((24, 34, 54), C_DIM, "•"),
        "active": ((24, 48, 74), C_CYAN, "…"),
        "ok": ((14, 58, 48), C_EMERALD, "✓"),
        "fail": ((68, 22, 32), C_RED, "✕"),
        "warn": ((68, 46, 16), C_AMBER, "!"),
    }
    bg, col, sym = colors[status]
    draw_rounded_rect(dr, (x, y, x + w, y + 74), 14, fill=(14, 21, 38), outline=col if status != "pending" else (35, 48, 72), width=2 if status in ("active", "ok", "fail", "warn") else 1)
    dr.ellipse((x + 16, y + 17, x + 56, y + 57), fill=bg, outline=col, width=2)
    dr.text((x + 36, y + 37), sym, font=font(20, "bold"), fill=col, anchor="mm")
    dr.text((x + 72, y + 14), title, font=font(17, "bold"), fill=C_TEXT if status != "pending" else C_MUTED)
    dr.text((x + 72, y + 42), desc, font=font(14, "reg"), fill=C_MUTED if status != "pending" else C_DIM)

# ==============================
# SCENE RENDERERS
# ==============================
def render_scene_0_intro(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    e = ease_out_cubic(min(1.0, t / 0.8))

    draw_pill(dr, W // 2 - 195, int(115 - 20 * (1 - e)), "KH BOOTH  •  TECHNICAL WALKTHROUGH", font(16, "bold"), (45, 20, 38), C_PRIMARY, pad_x=22, pad_y=8, outline=C_PRIMARY)
    dr.text((W // 2, int(215 - 20 * (1 - e))), "LUỒNG XỬ LÝ TỰ ĐỘNG ĐỤC LỖ KHUNG ẢNH", font=font(52, "bold"), fill=C_TEXT, anchor="mm")
    dr.text((W // 2, int(275 - 15 * (1 - e))), "Từ file thiết kế ngoài (Canva / Photoshop / Figma) → PNG trong suốt đạt chuẩn kiểm định 2 đầu", font=font(22, "reg"), fill=C_MUTED, anchor="mm")

    nodes = [
        ("01", "Nạp & Giải mã", "RGBA trên Canvas ẩn", C_CYAN),
        ("02", "Phân loại", "Alpha > 2% hay Color", C_VIOLET),
        ("03", "Flood-Fill DFS", "Gom cụm & lọc nhiễu", C_CYAN),
        ("04", "Làm sạch", "Opening + Dọn viền", C_AMBER),
        ("05", "Đục Alpha", "Sắp thứ tự & xuất PNG", C_PRIMARY),
        ("06", "Hậu kiểm UI", "Cọ đục/bù + Mẫu ảnh", C_PRIMARY),
        ("07", "Sharp & R2", "Kiểm định tâm + Lưu DB", C_EMERALD),
    ]
    start_x = 92
    card_w = 232
    gap = 18
    cy = 390
    for i, (num, title, desc, col) in enumerate(nodes):
        appear = ease_out_cubic((t - 0.35 - i * 0.18) / 0.45)
        if appear <= 0:
            continue
        nx = start_x + i * (card_w + gap)
        ny = int(cy + (1 - appear) * 40)
        draw_rounded_rect(dr, (nx, ny, nx + card_w, ny + 250), 18, fill=C_CARD, outline=col, width=2)
        draw_rounded_rect(dr, (nx + 18, ny + 18, nx + 74, ny + 62), 12, fill=(24, 34, 56), outline=col, width=2)
        dr.text((nx + 46, ny + 40), num, font=font(20, "monob"), fill=col, anchor="mm")
        dr.text((nx + 18, ny + 92), title, font=font(21, "bold"), fill=C_TEXT)
        draw_wrapped(dr, nx + 18, ny + 130, desc, font(16, "reg"), C_MUTED, card_w - 36, line_gap=6)
        if i < len(nodes) - 1 and appear > 0.7:
            ax = nx + card_w + 2
            ay = ny + 125
            dr.line((ax, ay, ax + gap - 4, ay), fill=col, width=3)

    arch_a = ease_out_cubic((t - 1.8) / 0.6)
    if arch_a > 0:
        ay = int(715 + (1 - arch_a) * 30)
        draw_rounded_rect(dr, (92, ay, 1558, ay + 120), 18, fill=(16, 26, 46), outline=C_CYAN, width=2)
        dr.text((124, ay + 24), "PHÍA TRÌNH DUYỆT (CLIENT-SIDE COMPUTER VISION)", font=font(18, "bold"), fill=C_CYAN)
        dr.text((124, ay + 60), "Chạy thuần HTML5 Canvas + KonvaJS ngay trên máy Admin — Không phụ thuộc AI, phản hồi tức thì khi chỉnh tham số & cọ tay", font=font(18, "reg"), fill=C_TEXT)
        draw_rounded_rect(dr, (1582, ay, 1828, ay + 120), 18, fill=(14, 42, 42), outline=C_EMERALD, width=2)
        dr.text((1606, ay + 24), "BACKEND SHARP", font=font(18, "bold"), fill=C_EMERALD)
        dr.text((1606, ay + 58), "Kiểm định 2 đầu\nR2 + WebP 480px", font=font(16, "reg"), fill=C_TEXT)

    dr.rectangle((0, H - 70, W, H), fill=(11, 17, 32))
    dr.line((0, H - 70, W, H - 70), fill=(30, 41, 59), width=2)
    dr.rectangle((0, H - 4, int(W * prog_all), H), fill=C_PRIMARY)
    dr.text((W // 2, H - 36), "Bắt đầu mô phỏng trực quan từng giai đoạn trên mẫu khung 2×2 (1000 × 1250 px)", font=font(20, "semi"), fill=C_TEXT, anchor="mm")
    return im


def render_scene_1_decode(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 1, "Giải mã ảnh gốc lên Canvas ẩn để trích xuất ma trận byte RGBA của toàn bộ điểm ảnh.", "GIAI ĐOẠN 1 / 7", prog_all)
    stage_rect = draw_stage_frame(im, dr, title="DROPZONE & CANVAS ẨN — sweet_pastel_2x2.jpg", badge=("1000 × 1250 px", (24, 44, 68), C_CYAN))

    drop_e = ease_out_cubic(t / 1.1)
    scale = lerp(0.82, 0.98, drop_e)
    off_y = int((1 - drop_e) * 45)
    px, py, tw, th, sc = paste_frame_on_stage(im, ASSETS["orig_img"], stage_rect, scale=scale, offset_y=off_y)

    scan_p = ease_in_out_cubic((t - 1.1) / 3.4)
    if t >= 1.1:
        sy_line = py + int(th * scan_p)
        ov = Image.new("RGBA", (tw, max(1, int(th * scan_p))), (56, 189, 248, 28))
        im.paste(ov, (px, py), ov)
        dr = ImageDraw.Draw(im)
        dr.line((px - 10, sy_line, px + tw + 10, sy_line), fill=C_CYAN, width=4)
        draw_pill(dr, px + tw - 225, max(py + 6, sy_line - 36), "RGBA: [255, 255, 255, 255]", font(13, "monob"), (11, 22, 40), C_CYAN, pad_x=10, pad_y=4, outline=C_CYAN)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 1 • NẠP & GIẢI MÃ ẢNH", heading="Tải file thiết kế & trích xuất mảng RGBA")
    iy = draw_wrapped(dr, ix, iy, "Admin chọn file ảnh thiết kế (PNG / WebP / JPG). Trình duyệt vẽ ảnh lên <canvas> ẩn giữ nguyên độ phân giải gốc để đọc giá trị màu từng điểm ảnh.", font(18, "reg"), C_MUTED, iw)
    iy += 18

    scanned_px = int(1_250_000 * scan_p) if t >= 1.1 else 0
    draw_metric_card(dr, ix, iy, iw // 2 - 10, 108, "ĐỘ PHÂN GIẢI GỐC", "1000 × 1250 px", C_CYAN, "Tỷ lệ khung chuẩn 4:5")
    draw_metric_card(dr, ix + iw // 2 + 10, iy, iw // 2 - 10, 108, "TỔNG ĐIỂM ẢNH ĐÃ ĐỌC", f"{scanned_px:,}", C_EMERALD if scan_p >= 1 else C_AMBER, "1.250.000 pixel × 4 kênh")
    iy += 130

    draw_rounded_rect(dr, (ix, iy, ix + iw, iy + 270), 16, fill=(13, 20, 36), outline=C_CARD_BORDER, width=1)
    dr.text((ix + 20, iy + 18), "MẪU DỮ LIỆU KÊNH MÀU TẠI VÙNG Ô ẢNH", font(15, "bold"), fill=C_TEXT)
    channels = [
        ("Kênh R (Red)", 255, (239, 68, 68)),
        ("Kênh G (Green)", 255, (34, 197, 94)),
        ("Kênh B (Blue)", 255, (59, 130, 246)),
        ("Kênh A (Alpha)", 255, C_VIOLET),
    ]
    for ci, (cname, cval, ccol) in enumerate(channels):
        by = iy + 58 + ci * 50
        dr.text((ix + 20, by + 4), cname, font=font(16, "semi"), fill=C_MUTED)
        bar_x, bar_w = ix + 190, iw - 280
        draw_rounded_rect(dr, (bar_x, by + 6, bar_x + bar_w, by + 24), 8, fill=(24, 34, 56))
        fill_w = int(bar_w * ease_out_cubic((t - 1.4 - ci * 0.25) / 0.8))
        if fill_w > 4:
            draw_rounded_rect(dr, (bar_x, by + 6, bar_x + fill_w, by + 24), 8, fill=ccol)
        dr.text((ix + iw - 20, by + 4), f"{cval}" if fill_w > 10 else "—", font=font(16, "monob"), fill=C_TEXT, anchor="ra")

    iy += 292
    if t > 4.0:
        draw_check_row(dr, ix, iy, iw, "Tự động kích hoạt phát hiện (Auto Mode)", "Vừa hoàn tất đọc pixel → chuyển sang phân loại Alpha / Color", "ok")
    else:
        draw_check_row(dr, ix, iy, iw, "Đang giải mã createImageBitmap...", "Chuẩn bị dữ liệu cho bộ dò lỗ tự động", "active")
    return im


def render_scene_2_classify(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 2, "Kiểm tra tỷ lệ trong suốt (Alpha ≤ 10): vì đạt 0% ≤ 2%, hệ thống chuyển sang dò 4 màu đánh dấu.", "GIAI ĐOẠN 2 / 7", prog_all)
    stage_rect = draw_stage_frame(im, dr, title="PHÂN LOẠI TỰ ĐỘNG — ALPHA vs. COLOR", badge=("Chế độ: COLOR", (45, 22, 42), C_PRIMARY) if t > 2.2 else ("Đang kiểm tra Alpha...", (24, 44, 68), C_CYAN))

    rgba = ASSETS["rgba"]
    tol = 50
    all_white = (
        (rgba[:, :, 3] >= 200)
        & (np.abs(rgba[:, :, 0].astype(np.int16) - 255) <= tol)
        & (np.abs(rgba[:, :, 1].astype(np.int16) - 255) <= tol)
        & (np.abs(rgba[:, :, 2].astype(np.int16) - 255) <= tol)
    )
    if (2.3 <= t <= 3.3) or (t >= 5.1):
        pulse = 0.55 + 0.35 * math.sin(t * 6)
        show_img = overlay_mask_tint(rgba, all_white, C_CYAN, int(130 * pulse))
    else:
        show_img = ASSETS["orig_img"]

    paste_frame_on_stage(im, show_img, stage_rect, scale=0.98)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 2 • PHÂN LOẠI CHẾ ĐỘ", heading="Nhánh Alpha hay nhánh Màu đặc (Color)?")

    alpha_done = t > 1.8
    draw_check_row(
        dr, ix, iy, iw,
        "Nhánh A: Kiểm tra lỗ trong suốt (Alpha ≤ 10)",
        "Phát hiện 0,00% pixel trong suốt (ngưỡng > 2%) → Không phải PNG đã đục",
        "fail" if alpha_done else "active"
    )
    iy += 92

    draw_rounded_rect(dr, (ix, iy, ix + iw, iy + 390), 16, fill=(13, 20, 36), outline=C_CARD_BORDER, width=1)
    dr.text((ix + 20, iy + 18), "Nhánh B: Thử lần lượt 4 màu đánh dấu (Tolerance = 50)", font(17, "bold"), fill=C_TEXT)
    dr.text((ix + 20, iy + 46), "Điều kiện pixel hợp lệ: alpha ≥ 200 và |ΔR|, |ΔG|, |ΔB| ≤ 50", font(14, "mono"), fill=C_MUTED)

    cands = [
        ("Trắng  (255, 255, 255)", (255, 255, 255), "56,4% diện tích  (4 vùng chính)", 2.2, True),
        ("Xanh lá (0, 255, 0)", (34, 197, 94), "0,0%  (0 vùng)", 3.2, False),
        ("Magenta (255, 0, 255)", (236, 72, 153), "0,0%  (0 vùng)", 3.9, False),
        ("Xanh dương (0, 0, 255)", (59, 130, 246), "0,0%  (0 vùng)", 4.5, False),
    ]
    for ci, (cname, swatch, res_txt, t_start, is_winner) in enumerate(cands):
        ry = iy + 86 + ci * 72
        active_now = t_start <= t < t_start + 0.85
        finished = t >= t_start + 0.65
        win_hl = is_winner and t >= 5.1
        border = C_EMERALD if win_hl else (C_CYAN if active_now else (36, 49, 74))
        bg = (14, 48, 42) if win_hl else ((20, 34, 58) if active_now else (18, 26, 44))
        draw_rounded_rect(dr, (ix + 18, ry, ix + iw - 18, ry + 60), 12, fill=bg, outline=border, width=2 if (win_hl or active_now) else 1)
        dr.ellipse((ix + 34, ry + 16, ix + 62, ry + 44), fill=swatch, outline=(148, 163, 184), width=2)
        dr.text((ix + 78, ry + 12), cname, font=font(16, "bold"), fill=C_TEXT)
        if finished or active_now:
            dr.text((ix + 78, ry + 35), res_txt if finished else "Đang quét vùng liên thông...", font=font(14, "mono"), fill=C_EMERALD if win_hl else C_MUTED)
        if win_hl:
            draw_pill(dr, ix + iw - 150, ry + 14, "ĐƯỢC CHỌN", font(13, "bold"), C_EMERALD, (10, 20, 18), pad_x=12, pad_y=6)

    iy += 412
    if t >= 5.1:
        draw_check_row(dr, ix, iy, iw, "Kết luận: Dùng chế độ COLOR — Màu Trắng", "Tổng diện tích vùng khớp lớn nhất → chuyển sang lọc cụm Flood-Fill", "ok")
    return im


def render_scene_3_floodfill(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 3, "Gom cụm Flood-Fill DFS 4 hướng, tự động loại bỏ đốm nhiễu < 0,5% và vùng trắng chạm mép ảnh.", "GIAI ĐOẠN 3 / 7", prog_all)
    stage_rect = draw_stage_frame(im, dr, title="FLOOD-FILL DFS 4 HƯỚNG & LỌC NHIỄU", badge=("4 cụm hợp lệ", (14, 58, 48), C_EMERALD) if t > 4.6 else ("Đang gom cụm...", (24, 44, 68), C_CYAN))

    rgba = ASSETS["rgba"].copy()
    labels = ASSETS["labels"]

    wave_p = ease_out_cubic(t / 2.6)
    yy, xx = np.indices((FH, FW))

    cluster_colors = [
        (56, 189, 248),
        (167, 139, 250),
        (16, 185, 129),
        (244, 114, 182),
    ]
    for ci, slot in enumerate(ASSETS["slots"]):
        lid = slot["id"]
        cmask = (labels == lid)
        cx, cy = slot["x"] + slot["w"] / 2, slot["y"] + slot["h"] / 2
        dist = np.abs(xx - cx) + np.abs(yy - cy)
        max_d = slot["w"] / 2 + slot["h"] / 2 + 20
        grown = cmask & (dist <= max_d * wave_p)
        col = cluster_colors[ci % len(cluster_colors)]
        for ch in range(3):
            rgba[grown, ch] = (rgba[grown, ch] * 0.45 + col[ch] * 0.55).astype(np.uint8)

    filter_stage = t >= 3.0
    for lid, rx, ry, rw, rh, area in ASSETS["rejected_border"]:
        rmask = (labels == lid)
        col = C_RED if filter_stage else C_AMBER
        for ch in range(3):
            rgba[rmask, ch] = (rgba[rmask, ch] * 0.35 + col[ch] * 0.65).astype(np.uint8)
    for lid, rx, ry, rw, rh, area in ASSETS["rejected_small"]:
        rmask = (labels == lid)
        col = C_RED if filter_stage else C_AMBER
        for ch in range(3):
            rgba[rmask, ch] = (rgba[rmask, ch] * 0.35 + col[ch] * 0.65).astype(np.uint8)

    px, py, tw, th, sc = paste_frame_on_stage(im, Image.fromarray(rgba, mode="RGBA"), stage_rect, scale=0.98)
    dr = ImageDraw.Draw(im)

    if filter_stage:
        bx0, by0 = px, py
        bx1, by1 = px + int(92 * sc), py + int(92 * sc)
        dr.rectangle((bx0, by0, bx1, by1), outline=C_RED, width=3)
        dr.line((bx0, by0, bx1, by1), fill=C_RED, width=3)
        dr.line((bx1, by0, bx0, by1), fill=C_RED, width=3)
        draw_pill(dr, bx1 + 8, by0 + 10, "LOẠI: Chạm mép ngoài", font(13, "bold"), C_RED, (255, 255, 255), pad_x=10, pad_y=4)

        sx0, sy0 = px + int(104 * sc), py + int(662 * sc)
        sx1, sy1 = px + int(154 * sc), py + int(712 * sc)
        dr.rectangle((sx0, sy0, sx1, sy1), outline=C_RED, width=3)
        dr.line((sx0, sy0, sx1, sy1), fill=C_RED, width=3)
        draw_pill(dr, sx1 + 10, sy0 + 6, "LOẠI: Nhỏ < 0,5% (0,24%)", font(13, "bold"), C_RED, (255, 255, 255), pad_x=10, pad_y=4)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 3 • GOM CỤM & LỌC NHIỄU", heading="Iterative Flood-Fill DFS (4 hướng)")
    iy = draw_wrapped(dr, ix, iy, "Duyệt toàn ảnh bằng ngăn xếp mảng tĩnh Int32Array (tránh tràn stack trên ảnh độ phân giải cao), gom pixel liền kề 4 hướng (Trái · Phải · Trên · Dưới).", font(17, "reg"), C_MUTED, iw)
    iy += 18

    draw_check_row(dr, ix, iy, iw, "Phát hiện 6 cụm pixel màu trắng ban đầu", "4 ô chính + 1 mảng góc chạm viền + 1 chấm trang trí nhỏ", "ok" if wave_p > 0.85 else "active")
    iy += 90
    draw_check_row(dr, ix, iy, iw, "Bộ lọc 1 — Loại vùng chạm mép ảnh", "Loại mảng trắng góc trên-trái (touchesBorder = true)", "fail" if filter_stage else "pending")
    iy += 90
    draw_check_row(dr, ix, iy, iw, "Bộ lọc 2 — Loại nhiễu diện tích < 0,5%", "Loại chấm trắng nhỏ ở đáy khung (0,24% < 0,50%)", "fail" if t >= 3.8 else "pending")
    iy += 90
    draw_check_row(dr, ix, iy, iw, "Giữ lại đúng 4 cụm lỗ ảnh hợp lệ", "Sẵn sàng đưa mặt nạ nhị phân sang bước làm sạch hình thái học", "ok" if t >= 4.6 else "pending")
    iy += 100

    draw_rounded_rect(dr, (ix, iy, ix + iw, iy + 115), 14, fill=(13, 20, 36), outline=C_CARD_BORDER, width=1)
    dr.text((ix + 20, iy + 16), "Cấu trúc duyệt 4-lân cận:", font(15, "bold"), fill=C_CYAN)
    dr.text((ix + 20, iy + 46), "Mỗi pixel đẩy vào stack tối đa 1 lần → Độ phức tạp tuyến tính O(W × H)", font(15, "reg"), fill=C_MUTED)
    dr.text((ix + 20, iy + 74), "Kết quả: labels[] + rawMask[] cho 4 vùng lỗ hợp lệ", font(14, "mono"), fill=C_EMERALD)
    return im


def render_scene_4_opening(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 4, "Phép mở hình thái học (Co trước, Giãn sau) cắt cầu nối mảnh, bảo vệ sticker đè góc và cảnh báo lấp đầy < 90%.", "GIAI ĐOẠN 4A / 7", prog_all)
    stage_rect = draw_stage_frame(im, dr, title="MORPHOLOGICAL OPENING — CO (ERODE) → GIÃN (DILATE)", badge=("Bán kính mở r = 3–4px", (68, 46, 16), C_AMBER))

    if t < 1.8:
        cur_mask = ASSETS["raw_mask"]
        phase_lbl = "Mặt nạ thô (còn cầu nối trắng ở đáy Ô #2)"
        tint = C_AMBER
    elif t < 3.6:
        cur_mask = ASSETS["eroded_mask"]
        phase_lbl = "Pha 1: CO (Erode) — Cắt đứt cầu nối & lùi khỏi sticker"
        tint = C_RED
    else:
        cur_mask = ASSETS["opened_mask"]
        phase_lbl = "Pha 2: GIÃN (Dilate) — Phục hồi viền chuẩn, giữ nguyên sticker"
        tint = C_EMERALD

    show_img = overlay_mask_tint(ASSETS["rgba"], cur_mask, tint, 135)
    px, py, tw, th, sc = paste_frame_on_stage(im, show_img, stage_rect, scale=0.98)
    dr = ImageDraw.Draw(im)

    r1 = (px + int(475 * sc), py + int(75 * sc), px + int(570 * sc), py + int(170 * sc))
    r2 = (px + int(390 * sc), py + int(325 * sc), px + int(470 * sc), py + int(378 * sc))
    dr.rectangle(r1, outline=C_AMBER, width=3)
    dr.rectangle(r2, outline=C_CYAN, width=3)
    draw_pill(dr, r1[0] - 10, r1[1] - 32, "Sticker góc", font(12, "bold"), C_AMBER, (15, 23, 42), pad_x=8, pad_y=3)
    draw_pill(dr, r2[2] + 8, r2[1] + 6, "Cầu nối mảnh", font(12, "bold"), C_CYAN, (15, 23, 42), pad_x=8, pad_y=3)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 4A • MỞ HÌNH THÁI HỌC", heading="Làm sạch mặt nạ & Bảo vệ chi tiết đè góc")
    draw_pill(dr, ix, iy, phase_lbl, font(15, "bold"), (24, 34, 56), tint, pad_x=14, pad_y=8, outline=tint)
    iy += 54

    crop_w = (iw - 20) // 2
    crop_h = 210
    c1 = show_img.crop((470, 72, 575, 177)).resize((crop_w, crop_h), Image.NEAREST)
    c2 = show_img.crop((385, 318, 475, 382)).resize((crop_w, crop_h), Image.NEAREST)

    im.paste(c1, (ix, iy))
    im.paste(c2, (ix + crop_w + 20, iy))
    dr = ImageDraw.Draw(im)
    dr.rectangle((ix, iy, ix + crop_w, iy + crop_h), outline=C_AMBER, width=2)
    dr.rectangle((ix + crop_w + 20, iy, ix + iw, iy + crop_h), outline=C_CYAN, width=2)
    draw_pill(dr, ix + 10, iy + 10, "Cận cảnh: Sticker đè góc Ô #2", font(13, "bold"), (11, 17, 32), C_AMBER, pad_x=10, pad_y=4)
    draw_pill(dr, ix + crop_w + 30, iy + 10, "Cận cảnh: Cầu nối trắng bị cắt", font(13, "bold"), (11, 17, 32), C_CYAN, pad_x=10, pad_y=4)
    iy += crop_h + 22

    draw_check_row(dr, ix, iy, iw, "Tách 1D Ngang → Dọc (O(N · r))", "Bán kính thích ứng = 2,5% cạnh nhỏ nhất của lỗ (Slider Mịn: 0–10px)", "ok")
    iy += 86
    draw_check_row(dr, ix, iy, iw, "Cắt đứt chi tiết dính mảnh", "Erode xóa cầu nối trắng thừa → Dilate khôi phục lại cạnh thẳng của lỗ", "ok" if t >= 3.6 else "active")
    iy += 86
    s2 = ASSETS["slots"][1]
    pct_cov = max(11, int(round((1 - s2["fill"]) * 100)))
    draw_check_row(
        dr, ix, iy, iw,
        f"Cảnh báo tự động: Ô #2 bị che ~{pct_cov}% diện tích",
        "Tỷ lệ pixel đục < 90% khung bao (do sticker góc) → Cảnh báo Admin kiểm tra",
        "warn" if t >= 4.0 else "pending"
    )
    return im


def render_scene_5_edge_expand(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 4, "Nở mặt nạ có điều kiện (Edge Expansion): ăn sạch 2–3 lớp viền sáng răng cưa nhưng dừng ngay khi chạm viền tối.", "GIAI ĐOẠN 4B / 7", prog_all)

    step_idx = min(3, int(t / 1.35))
    cur_mask = ASSETS["expand_steps"][step_idx]

    stage_rect = draw_stage_frame(im, dr, title="DỌN VIỀN RĂNG CƯA (EDGE EXPANSION)", badge=(f"Vòng lặp: {step_idx} / 3 bước", (14, 58, 48), C_EMERALD))

    px, py, tw, th, sc = paste_frame_on_stage(im, overlay_mask_tint(ASSETS["rgba"], cur_mask, C_EMERALD, 145), stage_rect, scale=0.72, offset_x=-190)
    dr = ImageDraw.Draw(im)

    zx0, zy0, zsize = 34, 78, 26
    patch_rgba = ASSETS["rgba"][zy0:zy0 + zsize, zx0:zx0 + zsize].copy()
    patch_m = cur_mask[zy0:zy0 + zsize, zx0:zx0 + zsize]

    lx0, ly0 = px + int(zx0 * sc), py + int(zy0 * sc)
    lx1, ly1 = px + int((zx0 + zsize) * sc), py + int((zy0 + zsize) * sc)
    dr.rectangle((lx0, ly0, lx1, ly1), outline=C_EMERALD, width=3)

    gx0, gy0 = 560, 230
    cell = 17
    gw = zsize * cell
    dr.line((lx1, (ly0 + ly1) // 2, gx0, gy0 + gw // 2), fill=C_EMERALD, width=2)
    draw_rounded_rect(dr, (gx0 - 12, gy0 - 46, gx0 + gw + 12, gy0 + gw + 46), 16, fill=(10, 16, 30), outline=C_EMERALD, width=2)
    dr.text((gx0, gy0 - 32), f"PHÓNG TO MỨC PIXEL ({zsize}×{zsize} px) — BƯỚC {step_idx}/3", font=font(14, "bold"), fill=C_EMERALD)

    for py_i in range(zsize):
        for px_i in range(zsize):
            r, g, b, _ = patch_rgba[py_i, px_i]
            x_c = gx0 + px_i * cell
            y_c = gy0 + py_i * cell
            if patch_m[py_i, px_i] == 1:
                c_fill = (16, 155, 110) if ((px_i + py_i) % 2 == 0) else (12, 128, 92)
            else:
                c_fill = (int(r), int(g), int(b))
            dr.rectangle((x_c, y_c, x_c + cell - 1, y_c + cell - 1), fill=c_fill, outline=(20, 28, 44))

    dr.text((gx0, gy0 + gw + 14), "Xanh lục = Đã đưa vào mặt nạ đục   |   Viền tối (lum ≈ 40) = Được bảo toàn", font(13, "reg"), fill=C_MUTED)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 4B • DỌN SẠCH VIỀN MÉP", heading="Xóa vệt sáng răng cưa mà không lẹm khung")
    iy = draw_wrapped(dr, ix, iy, "Ảnh JPEG hoặc ảnh khử răng cưa luôn còn 1–3 pixel viền trắng xám quanh mép lỗ. Hệ thống nở mặt nạ ra 4 hướng nhưng kiểm soát chặt bằng ngưỡng độ chói:", font(17, "reg"), C_MUTED, iw)
    iy += 18

    draw_metric_card(dr, ix, iy, iw // 2 - 10, 114, "LỖ MÀU TRẮNG (R,G,B ≥ 230)", "Luminance ≥ 165", C_EMERALD, "Ăn sạch viền sáng, dừng ở viền tối")
    draw_metric_card(dr, ix + iw // 2 + 10, iy, iw // 2 - 10, 114, "LỖ MÀU KHÁC (Xanh/Magenta)", "|ΔR|+|ΔG|+|ΔB| ≤ 120", C_CYAN, "Khoảng cách màu Manhattan")
    iy += 136

    steps_info = [
        ("Bước 0 — Sau Opening", "Còn dải viền xám trắng (luminance ~198) bám sát mép lỗ"),
        ("Bước 1 — Nở lớp 1", "Nuốt hàng pixel răng cưa đầu tiên tiếp giáp 4 hướng"),
        ("Bước 2 — Nở lớp 2", "Dọn sạch lớp viền sáng thứ hai sát đường khung tối"),
        ("Bước 3 — Chạm viền tối & Dừng", "Viền khung có luminance ≈ 40 < 165 → Không bị đục lẹm!"),
    ]
    for si, (st_t, st_d) in enumerate(steps_info):
        st_state = "ok" if step_idx > si else ("active" if step_idx == si else "pending")
        if step_idx == 3 and si == 3:
            st_state = "ok"
        draw_check_row(dr, ix, iy, iw, st_t, st_d, st_state)
        iy += 84
    return im


def render_scene_6_punch_order(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 5, "Sắp xếp ô theo thứ tự đọc (trên→dưới, trái→phải), gán Alpha = 0 cho mặt nạ và xuất ảnh PNG trong suốt.", "GIAI ĐOẠN 5 / 7", prog_all)
    stage_rect = draw_stage_frame(im, dr, title="ĐỤC KÊNH ALPHA & SẮP THỨ TỰ ĐỌC", badge=("Đã đục lỗ: PNG Alpha=0", (14, 58, 48), C_EMERALD) if t > 1.8 else ("Đang áp mặt nạ...", (45, 22, 42), C_PRIMARY))

    wipe_p = ease_in_out_cubic((t - 0.3) / 2.0)
    sx, sy, sw, sh = stage_rect
    sc = 0.98
    tw, th = int(FW * sc), int(FH * sc)
    px = sx + (sw - tw) // 2
    py = sy + (sh - th) // 2

    ck = CHECKER_FRAME.resize((tw, th), Image.NEAREST).convert("RGBA")
    punched_res = ASSETS["punched_img"].resize((tw, th), Image.LANCZOS)
    punched_comp = Image.alpha_composite(ck, punched_res).convert("RGB")
    orig_res = ASSETS["orig_img"].resize((tw, th), Image.LANCZOS).convert("RGB")

    cut_y = int(th * wipe_p)
    blended = orig_res.copy()
    if cut_y > 0:
        blended.paste(punched_comp.crop((0, 0, tw, cut_y)), (0, 0))

    draw_rounded_rect(dr, (px + 8, py + 10, px + tw + 8, py + th + 10), 12, fill=(5, 9, 18))
    im.paste(blended, (px, py))
    dr = ImageDraw.Draw(im)
    dr.rectangle((px, py, px + tw, py + th), outline=(71, 85, 105), width=2)

    if 0.01 < wipe_p < 0.99:
        dr.line((px - 14, py + cut_y, px + tw + 14, py + cut_y), fill=C_PRIMARY, width=4)
        draw_pill(dr, px + tw - 175, py + cut_y - 34, "alpha = 0 (Trong suốt)", font(13, "monob"), C_PRIMARY, (255, 255, 255), pad_x=10, pad_y=4)

    for idx, sl in enumerate(ASSETS["slots"]):
        ap = ease_out_cubic((t - 2.4 - idx * 0.45) / 0.4)
        if ap <= 0:
            continue
        x0 = px + int(sl["x"] * sc)
        y0 = py + int(sl["y"] * sc)
        x1 = px + int((sl["x"] + sl["w"]) * sc)
        y1 = py + int((sl["y"] + sl["h"]) * sc)
        dr.rectangle((x0, y0, x1, y1), outline=C_PRIMARY if idx == 0 else C_CYAN, width=3)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        rad = int(24 * ap)
        draw_rounded_rect(dr, (cx - rad, cy - rad, cx + rad, cy + rad), 10, fill=C_PRIMARY if idx == 0 else (15, 23, 42), outline=C_TEXT, width=2)
        if ap > 0.5:
            dr.text((cx, cy), f"#{idx + 1}", font=font(20, "bold"), fill=(255, 255, 255), anchor="mm")

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 5 • ĐỤC KÊNH ALPHA & XUẤT PNG", heading="Biến mặt nạ thành lỗ trong suốt & đánh số")
    draw_check_row(dr, ix, iy, iw, "Gán Alpha = 0 trên bản sao ảnh gốc", "Các vùng trắng đã biến thành trong suốt (hiện nền ca-rô trên Canvas)", "ok" if wipe_p >= 0.95 else "active")
    iy += 88
    draw_check_row(dr, ix, iy, iw, "Sắp xếp thứ tự đọc (sortReadingOrder)", "Gom hàng theo tâm Y (ngưỡng ½ chiều cao trung vị) → sắp X trái sang phải", "ok" if t >= 4.2 else ("active" if t >= 2.4 else "pending"))
    iy += 88
    draw_check_row(dr, ix, iy, iw, "Xuất file PNG tạm (punchedBlob) & gợi ý bố cục", "Tự nhận diện tỷ lệ 2×2 (4 ô ảnh) để điền sẵn thông tin frame", "ok" if t >= 4.5 else "pending")
    iy += 102

    draw_rounded_rect(dr, (ix, iy, ix + iw, iy + 278), 16, fill=(13, 20, 36), outline=C_CARD_BORDER, width=1)
    dr.text((ix + 20, iy + 16), "TỌA ĐỘ LAYOUT_CONFIG TỰ ĐỘNG (QUY ĐỔI 1000 × 1250 px)", font(14, "bold"), fill=C_CYAN)
    scale_real = 1000.0 / FW
    for idx, sl in enumerate(ASSETS["slots"]):
        ry = iy + 52 + idx * 54
        show_row = t >= 2.4 + idx * 0.45
        bg = (20, 30, 52) if show_row else (16, 22, 36)
        draw_rounded_rect(dr, (ix + 16, ry, ix + iw - 16, ry + 44), 10, fill=bg, outline=(46, 62, 92) if show_row else (28, 38, 58))
        draw_pill(dr, ix + 26, ry + 7, f"#{idx + 1}", font(14, "bold"), C_PRIMARY if show_row else (35, 45, 65), (255, 255, 255), pad_x=10, pad_y=4)
        rx, ry_c, rw, rh = int(sl["x"] * scale_real), int(sl["y"] * scale_real), int(sl["w"] * scale_real), int(sl["h"] * scale_real)
        coord_txt = f"x: {rx:4d}   y: {ry_c:4d}   width: {rw:3d}   height: {rh:3d} px" if show_row else "Đang sắp xếp..."
        dr.text((ix + 96, ry + 13), coord_txt, font=font(15, "mono"), fill=C_TEXT if show_row else C_DIM)
    return im


def render_scene_7_manual_preview(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 6, "Admin có thể dọn thêm bằng Cọ đục / Cọ bù / Đục phẳng ô và bật Mẫu ảnh (Layer 1) để kiểm chứng viền lỗ.", "GIAI ĐOẠN 6 / 7", prog_all)
    show_samples = t >= 2.6
    stage_rect = draw_stage_frame(
        im, dr,
        title="HẬU KIỂM KONVA STAGE — CỌ TAY & XEM THỬ MẪU ẢNH",
        badge=("Mẫu ảnh: BẬT", (14, 58, 48), C_EMERALD) if show_samples else ("Công cụ: Cọ đục (16px)", (68, 22, 32), C_PRIMARY)
    )

    sx, sy, sw, sh = stage_rect
    sc = 0.98
    tw, th = int(FW * sc), int(FH * sc)
    px = sx + (sw - tw) // 2
    py = sy + (sh - th) // 2

    comp = CHECKER_FRAME.resize((tw, th), Image.NEAREST).convert("RGBA")

    if show_samples:
        sample_alpha = ease_out_cubic((t - 2.6) / 0.8)
        for idx, sl in enumerate(ASSETS["slots"]):
            sp = ASSETS["sample_photos"][idx]
            sx0, sy0 = int(sl["x"] * sc), int(sl["y"] * sc)
            sw_s, sh_s = int(sl["w"] * sc) + 2, int(sl["h"] * sc) + 2
            sp_res = sp.resize((sw_s, sh_s), Image.LANCZOS).convert("RGBA")
            if sample_alpha < 0.99:
                sp_res.putalpha(int(255 * sample_alpha))
            comp.paste(sp_res, (sx0, sy0), sp_res)

    punched_res = ASSETS["punched_img"].resize((tw, th), Image.LANCZOS)
    comp = Image.alpha_composite(comp, punched_res)

    brush_t = clamp((t - 0.5) / 1.5)
    dr_c = ImageDraw.Draw(comp)
    smudge_cx, smudge_cy = int(525 * sc), int(585 * sc)
    if brush_t < 0.55 and not show_samples:
        dr_c.ellipse((smudge_cx - 12, smudge_cy - 8, smudge_cx + 12, smudge_cy + 8), fill=(240, 240, 245, 220))

    draw_rounded_rect(dr, (px + 8, py + 10, px + tw + 8, py + th + 10), 12, fill=(5, 9, 18))
    im.paste(comp.convert("RGB"), (px, py))
    dr = ImageDraw.Draw(im)
    dr.rectangle((px, py, px + tw, py + th), outline=(71, 85, 105), width=2)

    if 0.3 <= t <= 2.4:
        bx = int(lerp(px + smudge_cx - 48, px + smudge_cx + 28, brush_t))
        by = int(lerp(py + smudge_cy + 14, py + smudge_cy - 10, brush_t))
        dr.ellipse((bx - 22, by - 22, bx + 22, by + 22), outline=C_PRIMARY, width=3)
        dr.ellipse((bx - 3, by - 3, bx + 3, by + 3), fill=C_PRIMARY)
        draw_pill(dr, bx + 26, by - 16, "Cọ đục tay (quét xóa vệt sót)", font(13, "bold"), C_PRIMARY, (255, 255, 255), pad_x=10, pad_y=4)

    if t >= 3.5:
        st_x, st_y = px + int(532 * sc), py + int(114 * sc)
        dr.ellipse((st_x - 42, st_y - 42, st_x + 42, st_y + 42), outline=C_EMERALD, width=3)
        draw_pill(dr, st_x - 245, st_y - 68, "Sticker đè mượt lên ảnh mẫu!", font(13, "bold"), C_EMERALD, (10, 20, 18), pad_x=12, pad_y=5)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 6 • HẬU KIỂM & TINH CHỈNH", heading="Công cụ hoàn thiện thủ công trên Konva")

    tools = [
        ("Chọn ô", False),
        ("Cọ đục", not show_samples),
        ("Cọ bù", False),
        ("Đục phẳng ô", False),
        ("Mẫu ảnh", show_samples),
    ]
    tx = ix
    for tname, active in tools:
        bg = C_PRIMARY if active else (24, 34, 56)
        pw, _ = draw_pill(dr, tx, iy, tname, font(15, "bold"), bg, (255, 255, 255) if active else C_MUTED, pad_x=16, pad_y=8, outline=C_PRIMARY if active else (44, 58, 86))
        tx += pw + 10
    iy += 58

    draw_check_row(dr, ix, iy, iw, "Cọ đục & Cọ bù (Bán kính 4–40 px)", "Quét gán mask = 1 để đục thêm, hoặc mask = 0 để khôi phục chi tiết lẹm", "ok" if t >= 2.2 else "active")
    iy += 88
    draw_check_row(dr, ix, iy, iw, "Đục phẳng ô (punchSlotBoxes)", "Quét 1 chạm dọn sạch toàn bộ pixel sáng (luminance ≥ 160) trong các ô", "ok")
    iy += 88
    draw_check_row(dr, ix, iy, iw, "Kiểm chứng 2 lớp: Mẫu ảnh dưới Frame PNG", "Layer 1 (ảnh chân dung) đặt dưới Layer 2 (khung PNG đục lỗ) để soi viền", "ok" if t >= 3.4 else ("active" if show_samples else "pending"))
    iy += 88
    draw_check_row(dr, ix, iy, iw, "Chỉnh tọa độ Transformer & Preset", "Kéo thả từng ô, nhập số đo pixel hoặc áp bố cục 1×4, 2×2, 5_3_2, 7_4_3...", "ok")
    iy += 102

    btn_hl = t >= 4.8
    draw_rounded_rect(dr, (ix, iy, ix + iw, iy + 62), 14, fill=C_PRIMARY if btn_hl else (45, 24, 42), outline=(255, 130, 152) if btn_hl else C_PRIMARY, width=2)
    dr.text((ix + iw // 2, iy + 31), "LƯU FRAME VÀO HỆ THỐNG  →  POST /frames", font(18, "bold"), fill=(255, 255, 255), anchor="mm")
    return im


def render_scene_8_backend(t, dur, prog_all):
    im = BASE_BG.copy()
    dr = ImageDraw.Draw(im)
    draw_chrome(im, 7, "Backend kiểm định 2 đầu bằng Sharp (định dạng, kích thước, chồng lấn ≤ 5%, tâm Alpha ≤ 15), rồi lưu R2 & DB.", "GIAI ĐOẠN 7 / 7", prog_all)
    stage_rect = draw_stage_frame(im, dr, title="KIỂM ĐỊNH ALPHA TÂM Ô (SHARP RAW RGBA)", badge=("ĐẠT CHUẨN 4/4 Ô", (14, 58, 48), C_EMERALD) if t > 4.2 else ("Đang kiểm định...", (24, 44, 68), C_CYAN))

    px, py, tw, th, sc = paste_frame_on_stage(im, ASSETS["punched_img"], stage_rect, scale=0.98, show_checker=True)
    dr = ImageDraw.Draw(im)

    for idx, sl in enumerate(ASSETS["slots"]):
        x0, y0 = px + int(sl["x"] * sc), py + int(sl["y"] * sc)
        x1, y1 = px + int((sl["x"] + sl["w"]) * sc), py + int((sl["y"] + sl["h"]) * sc)
        cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
        dr.rectangle((x0, y0, x1, y1), outline=(56, 189, 248), width=2)

        probe_t = t - (2.0 + idx * 0.45)
        if probe_t >= 0:
            ring_r = int(12 + 34 * ((probe_t * 1.4) % 1.0))
            dr.ellipse((cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r), outline=C_EMERALD, width=2)
            dr.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), fill=C_EMERALD, outline=(255, 255, 255), width=2)
            dr.line((cx - 18, cy, cx + 18, cy), fill=C_EMERALD, width=2)
            dr.line((cx, cy - 18, cx, cy + 18), fill=C_EMERALD, width=2)
            draw_pill(dr, cx - 58, cy + 16, "α = 0 ≤ 15 ✓", font(13, "monob"), (14, 58, 48), C_EMERALD, pad_x=10, pad_y=4, outline=C_EMERALD)

    ix, iy, iw = draw_inspector_panel(dr, phase_tag="BƯỚC 7 • KIỂM ĐỊNH BACKEND & LƯU TRỮ", heading="Sharp Validator → Cloudflare R2 → DB")

    checks = [
        ("1. Định dạng & Kích thước ảnh", "PNG/WebP (≤ 40MP), khớp tuyệt đối 1000 × 1250 px với layout_config", 0.5),
        ("2. Cấu trúc & Giới hạn các ô slot", "4 ô (hợp lệ 1–12, group 2–8), số nguyên, ≥ 50×50 px, trong biên ảnh", 1.2),
        ("3. Chống chồng lấn AABB Overlap", "Diện tích giao giữa mọi cặp ô = 0,0% (ngưỡng tối đa ≤ 5%)", 1.8),
        ("4. Xác minh độ trong suốt tại tâm ô", "Giải mã raw RGBA kiểm tra 4 tâm (cx, cy): tất cả alpha = 0 ≤ 15", 3.9),
    ]
    for title, desc, t_ok in checks:
        st = "ok" if t >= t_ok else ("active" if t >= t_ok - 0.6 else "pending")
        draw_check_row(dr, ix, iy, iw, title, desc, st)
        iy += 84

    iy += 12
    st_e = ease_out_cubic((t - 4.4) / 0.7)
    if st_e > 0:
        cw = (iw - 20) // 2
        draw_rounded_rect(dr, (ix, iy, ix + cw, iy + 150), 16, fill=(14, 42, 46), outline=C_CYAN, width=2)
        dr.text((ix + 18, iy + 16), "CLOUDFLARE R2 STORAGE", font(15, "bold"), fill=C_CYAN)
        dr.text((ix + 18, iy + 48), "• frames/<id>.png (ảnh đã đục)", font(14, "mono"), fill=C_TEXT)
        dr.text((ix + 18, iy + 78), "• frames/thumbs/<id>.webp", font(14, "mono"), fill=C_EMERALD)
        dr.text((ix + 18, iy + 106), "  Tự nén 480px (quality 80%)", font(14, "reg"), fill=C_MUTED)

        draw_rounded_rect(dr, (ix + cw + 20, iy, ix + iw, iy + 150), 16, fill=(32, 24, 52), outline=C_VIOLET, width=2)
        dr.text((ix + cw + 38, iy + 16), "POSTGRESQL DATABASE", font(15, "bold"), fill=C_VIOLET)
        dr.text((ix + cw + 38, iy + 48), "• Lưu image_url + thumbnail_url", font(14, "reg"), fill=C_TEXT)
        dr.text((ix + cw + 38, iy + 76), "• Lưu layout_config JSON", font(14, "reg"), fill=C_TEXT)
        draw_pill(dr, ix + cw + 38, iy + 106, "is_active: false (Tạm ẩn chờ duyệt)", font(13, "bold"), (68, 46, 16), C_AMBER, pad_x=10, pad_y=4)

    if t >= 5.8:
        by = iy + 168
        draw_rounded_rect(dr, (ix, by, ix + iw, by + 62), 14, fill=(14, 68, 52), outline=C_EMERALD, width=2)
        dr.text((ix + iw // 2, by + 31), "HOÀN TẤT QUY TRÌNH — FRAME SẴN SÀNG KÍCH HOẠT CHO PHOTOBOOTH!", font(17, "bold"), fill=(255, 255, 255), anchor="mm")
    return im


# ==============================
# TIMELINE & FFMPEG STREAMING ENCODER
# ==============================
SCENES = [
    ("intro",      4.2, render_scene_0_intro),
    ("decode",     5.5, render_scene_1_decode),
    ("classify",   6.5, render_scene_2_classify),
    ("floodfill",  6.8, render_scene_3_floodfill),
    ("opening",    6.5, render_scene_4_opening),
    ("edge_clean", 6.0, render_scene_5_edge_expand),
    ("punch",      5.8, render_scene_6_punch_order),
    ("manual",     6.0, render_scene_7_manual_preview),
    ("backend",    7.5, render_scene_8_backend),
]

TOTAL_DUR = sum(d for _, d, _ in SCENES)
FADE_FRAMES = 8

def main():
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [
        ffmpeg_exe,
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-s", f"{W}x{H}",
        "-pix_fmt", "rgb24",
        "-r", str(FPS),
        "-i", "-",
        "-an",
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        OUT_PATH,
    ]
    ranges = []
    cur_f = 0
    for name, dur, fn in SCENES:
        nf = int(round(dur * FPS))
        ranges.append((name, cur_f, cur_f + nf, dur, fn))
        cur_f += nf

    print(f"Rendering {cur_f} frames ({cur_f/FPS:.1f}s) @ {W}x{H} {FPS}fps -> {OUT_PATH}", flush=True)
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=subprocess.PIPE)

    prev_tail_frame = None
    frame_idx = 0
    for s_idx, (name, f_start, f_end, dur, fn) in enumerate(ranges):
        nf = f_end - f_start
        print(f"  Scene {s_idx+1}/{len(ranges)}: {name} ({nf} frames)", flush=True)
        for lf in range(nf):
            t_local = lf / float(FPS)
            prog_all = (frame_idx + 1) / float(cur_f)
            im = fn(t_local, dur, prog_all)

            if prev_tail_frame is not None and lf < FADE_FRAMES:
                alpha = (lf + 1) / float(FADE_FRAMES + 1)
                im = Image.blend(prev_tail_frame, im, alpha)

            proc.stdin.write(im.tobytes())
            if lf == nf - 1:
                prev_tail_frame = im
            frame_idx += 1

    proc.stdin.close()
    stderr_out = proc.stderr.read().decode("utf-8", errors="ignore")
    ret = proc.wait()
    if ret != 0:
        print("FFMPEG ERROR:", stderr_out[-1200:], file=sys.stderr)
        sys.exit(ret)
    sz_mb = os.path.getsize(OUT_PATH) / (1024 * 1024)
    print(f"SUCCESS: {OUT_PATH} ({sz_mb:.2f} MB, {cur_f} frames, {cur_f/FPS:.1f}s)")

if __name__ == "__main__":
    main()
