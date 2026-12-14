# Makes the textures for Tiny Accra. All made from noise and drawing, so they are ours to ship.
import numpy as np, math, random
from PIL import Image, ImageDraw
from scipy import ndimage
import os
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'tiny-planet') + '/'
rng = np.random.default_rng(7); random.seed(7)

def vnoise(size, cells):
    g = rng.random((cells, cells))
    z = ndimage.zoom(np.tile(g, (3, 3)), size / cells, order=3)
    return z[size:2 * size, size:2 * size]
def fbm(size, base=4, octs=6, gain=0.5):
    t = np.zeros((size, size)); a = 1; s = 0
    for i in range(octs):
        c = base * 2 ** i
        if c > size // 2: break
        t += a * vnoise(size, c); s += a; a *= gain
    t /= s
    return (t - t.min()) / (t.max() - t.min())
def ramp(h, stops):
    xs = [s[0] for s in stops]; cols = np.array([s[1] for s in stops], float)
    out = np.zeros(h.shape + (3,))
    for k in range(3): out[..., k] = np.interp(h, xs, cols[:, k])
    return out
hexc = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def normal_from(height, strength):
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    n = np.dstack([-gx, gy, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return (n * 0.5 + 0.5) * 255
def save(arr, name, q=82):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(OUT + name, 'WEBP', quality=q, method=6)

def stones(height, col, n, rmin, rmax, colfn, hval):
    S = height.shape[0]
    for _ in range(n):
        cx, cy, r = rng.random() * S, rng.random() * S, rmin + rng.random() * (rmax - rmin)
        R = int(r * 1.7) + 2
        xs = (np.arange(int(cx) - R, int(cx) + R + 1)) % S
        ys = (np.arange(int(cy) - R, int(cy) + R + 1)) % S
        dx = (np.arange(int(cx) - R, int(cx) + R + 1) - cx)[None, :]
        dy = (np.arange(int(cy) - R, int(cy) + R + 1) - cy)[:, None]
        ex = 0.7 + rng.random() * 0.6
        d = (dx / (r * ex)) ** 2 + (dy / r) ** 2
        sub_h = height[np.ix_(ys, xs)]; sub_c = col[np.ix_(ys, xs)]
        m = d < 1
        bump = np.sqrt(np.clip(1 - d, 0, 1))
        sub_h[m] = np.maximum(sub_h[m], hval * bump[m] + sub_h[m] * 0.3)
        c = np.array(colfn(), float)
        shade = np.broadcast_to(0.72 + 0.4 * (1 - (dy / r + 1) * 0.5), d.shape)
        sub_c[m] = sub_c[m] * 0.12 + c * shade[m][:, None] * 0.88
        ring = (d > 1) & (d < 1.7) & np.broadcast_to(dy > 0, d.shape)
        sub_c[ring] *= 0.8
        height[np.ix_(ys, xs)] = sub_h; col[np.ix_(ys, xs)] = sub_c

# ---- laterite dirt (the track) ----
S = 1024
h = fbm(S, 4, 7) * 0.6 + fbm(S, 32, 4) * 0.4
col = ramp(h, [(0, hexc('#8c4424')), (0.35, hexc('#b05e34')), (0.6, hexc('#c4723f')), (0.8, hexc('#d68a52')), (1, hexc('#e6b083'))])
col *= (0.88 + rng.random((S, S))[..., None] * 0.2)
dust = fbm(S, 8, 5)[..., None] > 0.68
col = col * (1 - dust * 0.25) + dust * np.array(hexc('#d9a57a')) * 0.25
height = h * 0.35
def pebble():
    if random.random() < 0.55: return [random.randint(150, 200), random.randint(95, 140), random.randint(65, 100)]
    g = random.randint(135, 190); return [g, g - 5, g - 12]
stones(height, col, 1400, 1.2, 4.5, pebble, 1.0)
stones(height, col, 120, 5, 10, lambda: [random.randint(120, 160), random.randint(70, 95), random.randint(45, 65)], 1.3)
save(col, 'dirt.webp'); save(normal_from(height, 6), 'dirt-n.webp', 85)

# ---- grassy ground ----
S = 512
base = fbm(S, 4, 6)
col = ramp(base, [(0, hexc('#3d5f22')), (0.5, hexc('#5b7d2e')), (1, hexc('#86993f'))])
img = Image.fromarray(col.astype(np.uint8)).resize((S * 2, S * 2))
d = ImageDraw.Draw(img)
for _ in range(26000):
    x, y = random.random() * S * 2, random.random() * S * 2
    a = random.uniform(-0.6, 0.6) - math.pi / 2; l = random.uniform(5, 16)
    g = random.choice([(70, 110, 40), (95, 135, 50), (120, 150, 60), (55, 90, 35), (140, 160, 80)])
    for ox in (-S * 2, 0, S * 2):
        for oy in (-S * 2, 0, S * 2):
            d.line([(x + ox, y + oy), (x + ox + math.cos(a) * l, y + oy + math.sin(a) * l)], fill=g, width=2)
col = np.array(img.resize((S, S), Image.LANCZOS), float)
soil = fbm(S, 6, 5) > 0.7
col[soil] = col[soil] * 0.4 + np.array(hexc('#8a5a34')) * 0.6
save(col, 'grass.webp')

# ---- rock ----
S = 512
r1 = fbm(S, 4, 7); r2 = 1 - np.abs(fbm(S, 6, 5) * 2 - 1)
height = r1 * 0.7 + r2 ** 6 * 0.5
col = ramp(r1, [(0, hexc('#4c4640')), (0.5, hexc('#7a7068')), (0.8, hexc('#9a8f84')), (1, hexc('#b8aea2'))])
col[r2 > 0.965] *= 0.72
lich = fbm(S, 16, 4) > 0.72; col[lich] = col[lich] * 0.5 + np.array(hexc('#8c8a52')) * 0.5
col *= (0.9 + rng.random((S, S))[..., None] * 0.15)
save(col, 'rock.webp'); save(normal_from(height, 5), 'rock-n.webp', 85)

# ---- bark ----
S = 256
v = ndimage.zoom(np.tile(rng.random((8, 64)), (3, 3)), (S / 8, S / 64), order=3)[S:2 * S, S:2 * S]
v = (v - v.min()) / (v.max() - v.min())
col = ramp(v * 0.7 + fbm(S, 8, 4) * 0.3, [(0, hexc('#3b2a1d')), (0.5, hexc('#5e4632')), (1, hexc('#8a705a'))])
save(col, 'bark.webp')

# ---- painted plaster wall ----
S = 256
p = fbm(S, 4, 6)
col = np.full((S, S, 3), 235.0) * (0.86 + p[..., None] * 0.14)
grime = np.linspace(0, 1, S)[:, None] ** 3 * (0.6 + fbm(S, 8, 4) * 0.4)
col *= (1 - grime[..., None] * 0.35)
save(col, 'plaster.webp')

# ---- leaf clusters: 2 x 2 atlas (tropical, deep forest, savanna, palm frond) ----
def cluster(size, greens, n, leaf_len, shape='broad'):
    big = size * 2
    im = Image.new('RGBA', (big, big), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    c = big / 2
    for i in range(n):
        ang = random.random() * math.tau; rr = (random.random() ** 0.6) * big * 0.38
        x, y = c + math.cos(ang) * rr, c + math.sin(ang) * rr
        a = random.random() * math.tau; L = leaf_len * big * random.uniform(0.7, 1.2); W = L * (0.42 if shape == 'broad' else 0.3)
        g = random.choice(greens); k = random.uniform(0.75, 1.15)
        g = tuple(min(255, int(v * k)) for v in g)
        pts = [(t * L, math.sin(math.pi * t) ** 0.8 * W / 2) for t in np.linspace(0, 1, 14)]
        pts += [(t, -w) for t, w in reversed(pts)]
        ca, sa = math.cos(a), math.sin(a)
        d.polygon([(x + px * ca - py * sa, y + px * sa + py * ca) for px, py in pts], fill=g + (255,))
        lighter = tuple(min(255, int(v * 1.25)) for v in g)
        d.line([(x, y), (x + L * 0.9 * ca, y + L * 0.9 * sa)], fill=lighter + (255,), width=2)
    im = im.resize((size, size), Image.LANCZOS)
    a = np.array(im).astype(float)
    yy, xx = np.mgrid[0:size, 0:size]; dist = np.hypot(xx - size / 2, yy - size / 2) / (size / 2)
    a[..., :3] *= (0.62 + 0.45 * np.clip(dist, 0, 1))[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
def frond(size):
    big = size * 2
    im = Image.new('RGBA', (big, big), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    x0, y0, y1 = big / 2, big * 0.97, big * 0.03
    for t in np.linspace(0.05, 0.98, 46):
        y = y0 + (y1 - y0) * t
        L = big * 0.45 * math.sin(math.pi * min(1, t * 1.1)) ** 0.7 + 10
        for side in (-1, 1):
            g = random.choice([(64, 120, 40), (80, 138, 48), (52, 100, 34), (96, 150, 60)])
            d.polygon([(x0, y - 4), (x0 + side * L, y + L * 0.55), (x0, y + 8)], fill=g + (255,))
    d.line([(x0, y0), (x0, y1)], fill=(120, 125, 55, 255), width=7)
    return im.resize((size, size), Image.LANCZOS)
A = 512
atlas = Image.new('RGBA', (A * 2, A * 2), (0, 0, 0, 0))
atlas.paste(cluster(A, [(70, 125, 40), (88, 140, 46), (55, 105, 35), (110, 155, 55), (60, 118, 52)], 230, 0.11), (0, 0))
atlas.paste(cluster(A, [(36, 82, 30), (46, 98, 36), (30, 70, 28), (60, 110, 40)], 260, 0.12), (A, 0))
atlas.paste(cluster(A, [(110, 125, 50), (128, 140, 60), (95, 110, 45), (140, 135, 70)], 300, 0.07, 'narrow'), (0, A))
atlas.paste(frond(A), (A, A))
atlas.save(OUT + 'leaves.webp', 'WEBP', quality=86, method=6)

# ---- grass tuft ----
S = 256; big = S * 2
im = Image.new('RGBA', (big, big), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
for i in range(70):
    x = big / 2 + random.gauss(0, big * 0.13); hh = random.uniform(0.45, 0.95) * big; bend = random.uniform(-0.35, 0.35) * big
    w = random.uniform(5, 11)
    g = random.choice([(180, 205, 120), (160, 190, 100), (205, 220, 140), (140, 175, 90)])
    pts = [(x + bend * t * t - w * (1 - t), big - hh * t) for t in np.linspace(0, 1, 10)]
    pts += [(x + bend * t * t + w * (1 - t), big - hh * t) for t in np.linspace(1, 0, 10)]
    d.polygon(pts, fill=g + (255,))
a = np.array(im.resize((S, S), Image.LANCZOS)).astype(float); a[..., :3] *= np.linspace(1.1, 0.6, S)[::-1][:, None, None][::-1]
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(OUT + 'tuft.webp', 'WEBP', quality=86, method=6)

# ---- cloud ----
S = 256
yy, xx = np.mgrid[0:S, 0:S] / S
blob = np.zeros((S, S))
for _ in range(9):
    cx, cy, r = 0.3 + rng.random() * 0.4, 0.4 + rng.random() * 0.25, 0.12 + rng.random() * 0.14
    blob = np.maximum(blob, np.clip(1 - np.hypot(xx - cx, (yy - cy) * 1.3) / r, 0, 1))
n = fbm(S, 4, 6)
alpha = np.clip(blob * 1.6 * (0.55 + n * 0.7) - 0.15, 0, 1) ** 1.2
shade = 0.78 + 0.22 * (1 - yy) ** 0.7
rgb = np.dstack([shade * 255, shade * 253, shade * 250 + 2])
Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8)).save(OUT + 'cloud.webp', 'WEBP', quality=80, method=6)
print('ok')

# ---- clay: soft, smooth variation for the planet and the track (the reference looks like a clay render) ----
S = 512
soft = fbm(S, 3, 6) * 0.7 + fbm(S, 12, 4) * 0.3
g = 0.82 + soft * 0.22
save(np.dstack([g * 255] * 3), 'clay.webp', 88)
# the track: smooth tan dirt with faint tyre lines running along it (v runs along the track)
S = 512
t = fbm(S, 4, 6) * 0.6 + fbm(S, 16, 4) * 0.4
col = ramp(t, [(0, hexc('#b8703f')), (0.5, hexc('#c98351')), (1, hexc('#d8986a'))])
xx = np.arange(S)[None, :] / S
lines = np.zeros((S, S))
for c0 in (0.32, 0.38, 0.62, 0.69):
    wob = (vnoise(S, 6)[:, :1] - 0.5) * 0.02
    lines = np.maximum(lines, np.exp(-((xx - c0 - wob) / 0.008) ** 2) * 0.55)
col *= (1 - lines[..., None] * 0.18)
col *= (0.95 + rng.random((S, S))[..., None] * 0.06)
save(col, 'track.webp', 86)
print('clay ok')
