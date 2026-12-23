"""Generates facade tiles (albedo / normal / roughness) with windows for the LoD2 walls. UVs are in metres: u along the wall, v = height.
Tile = 2.4 m wide x 3.6 m tall (one bay, one storey), except the curtain-wall tile (1.5 m x 3.6 m). Wall base textures are Poly Haven (CC0)."""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); TEX = os.path.join(ROOT, 'public', 'textures', 'dus')
SS = 2
def wall(src, w, h, m_per_tex=2.5, tile_w_m=2.4):
    im = Image.open(os.path.join(TEX, src, 'diff.jpg')).convert('RGB'); px_per_m = w / tile_w_m
    s = int(m_per_tex * px_per_m); im = im.resize((s, s), Image.LANCZOS); a = np.array(im); a = np.tile(a, (h // s + 2, w // s + 2, 1))[:h, :w]
    r = Image.open(os.path.join(TEX, src, 'rough.jpg')).convert('L').resize((s, s), Image.LANCZOS); r = np.tile(np.array(r), (h // s + 2, w // s + 2))[:h, :w]
    return a.astype(np.float32), r.astype(np.float32)
def normal_from_height(hm, strength):
    gy, gx = np.gradient(hm.astype(np.float32)); n = np.dstack([-gx * strength, gy * strength, np.ones_like(hm)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)
def classic(name, src, frame_rgb, glass_rgb, sill=True, lintel=False, shutter=None):
    W, H = 1024, 1536; mpp = 2.4 / W; wl, r = wall(src, W, H)
    rgb = wl.copy(); rough = r * 0.9 + 25; hm = np.zeros((H, W), np.float32)
    def px(m): return int(m / mpp)
    cx = W // 2; ww, wh = px(1.25), px(1.85); x0, x1 = cx - ww // 2, cx + ww // 2; y1 = H - px(0.95); y0 = y1 - wh   # window opening, sill at 0.95 m above floor line
    # reveal: opening recessed 0.14 m
    hm[y0:y1, x0:x1] = -1.0
    rgb[y0 - 6:y1 + 6, x0 - 6:x1 + 6] *= 0.88   # soft contact shadow around the opening
    # glass: sky reflection gradient with a diagonal streak
    gh, gw = wh - 2 * px(0.07), ww - 2 * px(0.07); gx0, gy0 = x0 + px(0.07), y0 + px(0.07)
    yy = np.linspace(0, 1, gh)[:, None]; xx = np.linspace(0, 1, gw)[None, :]
    g = np.array(glass_rgb, np.float32)[None, None, :] * (0.55 + 0.9 * (1 - yy))[..., None] * np.ones((1, gw, 1), np.float32)
    streak = np.clip(1 - np.abs((xx * 1.0 + yy * 0.6) - 0.55) / 0.12, 0, 1)[..., None] * 38
    g = g + streak
    rgb[gy0:gy0 + gh, gx0:gx0 + gw] = np.clip(g, 0, 255); rough[gy0:gy0 + gh, gx0:gx0 + gw] = 14; hm[gy0:gy0 + gh, gx0:gx0 + gw] = -1.2
    # frame, mullion, transom
    fr = np.array(frame_rgb, np.float32); t = px(0.07)
    def box(a, b, c, d, val=1.0, col=fr, rv=70):
        rgb[b:d, a:c] = col; rough[b:d, a:c] = rv; hm[b:d, a:c] = val
    box(x0, y0, x1, y0 + t); box(x0, y1 - t, x1, y1); box(x0, y0, x0 + t, y1); box(x1 - t, y0, x1, y1)
    box(cx - t // 2, y0, cx + t // 2, y1, 1.1)
    tr = y0 + int(wh * 0.62); box(x0, tr - t // 2, x1, tr + t // 2, 1.1)
    if lintel: box(x0 - px(.1), y0 - px(.22), x1 + px(.1), y0 - px(.05), 0.9, np.array([190, 184, 172], np.float32), 85)
    if sill: box(x0 - px(.08), y1, x1 + px(.08), y1 + px(.1), 1.6, np.array([196, 191, 182], np.float32), 80)
    if shutter:
        sw = px(0.55)
        for sx in (x0 - sw - px(.03), x1 + px(.03)):
            rgb[y0:y1, sx:sx + sw] = shutter; rough[y0:y1, sx:sx + sw] = 80; hm[y0:y1, sx:sx + sw] = 0.8
            for sy in range(y0 + 8, y1 - 8, 14): rgb[sy:sy + 3, sx:sx + sw] *= 0.8; hm[sy:sy + 3, sx:sx + sw] = 0.5
    # storey cornice band at the very top of the tile (reads as a floor line)
    hm[0:px(0.06)] = 0.5; rgb[0:px(0.05)] *= 0.93
    save(name, rgb, rough, hm, 6.0)
def curtain(name, glass_rgb, mullion_rgb):
    W, H = 640, 1536; mpp = 1.5 / W; rgb = np.zeros((H, W, 3), np.float32); rough = np.full((H, W), 20, np.float32); hm = np.zeros((H, W), np.float32)
    yy = np.linspace(0, 1, H)[:, None, None]; g = np.array(glass_rgb, np.float32)[None, None, :] * (0.6 + 0.7 * (1 - yy)); rgb[:] = g
    xx = np.linspace(0, 1, W)[None, :]; rgb += (np.clip(1 - np.abs(xx * 1.2 + np.linspace(0, 1, H)[:, None] * 0.5 - 0.6) / 0.1, 0, 1))[..., None] * 30
    t = int(0.06 / mpp); m = np.array(mullion_rgb, np.float32)
    for (a, b, c, d) in [(0, 0, t, H), (W - t, 0, W, H), (0, 0, W, t), (0, H - int(0.9 / mpp), W, H - int(0.9 / mpp) + t)]: rgb[b:d, a:c] = m; rough[b:d, a:c] = 45; hm[b:d, a:c] = 1
    sp = H - int(0.9 / mpp); rgb[sp + t:H, :] = rgb[sp + t:H, :] * 0.35 + np.array([55, 60, 62], np.float32) * 0.65; rough[sp + t:H, :] = 60   # spandrel panel
    save(name, rgb, rough, hm, 4.0)
def blur(a, r=1.5):
    from scipy.ndimage import gaussian_filter
    return gaussian_filter(a, r)
def save(name, rgb, rough, hm, ns):
    d = os.path.join(TEX, name); os.makedirs(d, exist_ok=True)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(d, 'diff.jpg'), quality=90)
    Image.fromarray(normal_from_height(blur(hm), ns)).save(os.path.join(d, 'nor.jpg'), quality=92)
    Image.fromarray(np.clip(rough, 0, 255).astype(np.uint8)).save(os.path.join(d, 'rough.jpg'), quality=90)
    print('wrote', name)
classic('fac_classic_beige', 'beige_wall_001', (240, 240, 236), (60, 78, 92))
classic('fac_classic_stone', 'plastered_stone_wall', (52, 56, 58), (44, 58, 70), lintel=True)
classic('fac_brick', 'brick_wall_005', (236, 236, 230), (58, 72, 84), lintel=True, shutter=(70, 92, 82))
curtain('fac_glass', (74, 98, 112), (150, 156, 160))
