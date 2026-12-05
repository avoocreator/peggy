#!/usr/bin/env python3
"""Generator sprite pet Peg-Dock (pixel art 48x48, 6 animasi).

Menghasilkan per pet:
  src/assets/sprites/<id>/sheet.png     (6 kolom x 6 baris, 48px per frame)
  src/assets/sprites/<id>/meta.json     (animasi, fps, offset kepala)
  src/assets/sprites/<id>/acc-<k>.png   (aksesori, satu frame, selaras kepala)
Semua gambar dibuat dengan kode (tanpa aset pihak ketiga).
Jalankan: python3 tools/gen_pets.py
"""
import json, math, os
from PIL import Image, ImageDraw, ImageChops

S = 48
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'sprites')


def hx(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (255,)


class Layer:
    def __init__(s, color, outline=True, shd=True):
        s.m = Image.new('L', (S, S), 0)
        s.d = ImageDraw.Draw(s.m)
        s.color, s.outline, s.shd = color, outline, shd

    def ell(s, cx, cy, rx, ry):
        s.d.ellipse([round(cx - rx), round(cy - ry), round(cx + rx) - 1, round(cy + ry) - 1], fill=255)
        return s

    def poly(s, pts):
        s.d.polygon([(round(x), round(y)) for x, y in pts], fill=255)
        return s

    def rect(s, x0, y0, x1, y1):
        s.d.rectangle([round(x0), round(y0), round(x1) - 1, round(y1) - 1], fill=255)
        return s

    def rrect(s, x0, y0, x1, y1, r=2):
        s.d.rounded_rectangle([round(x0), round(y0), round(x1) - 1, round(y1) - 1], radius=r, fill=255)
        return s

    def clip(s, other):
        s.m = ImageChops.multiply(s.m, other.m if isinstance(other, Layer) else other)
        return s


class Canvas:
    def __init__(s, outline):
        s.img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
        s.ol = outline

    def paint(s, L):
        px = s.img.load()
        m = L.m.load()
        # fill + shading
        for y in range(S):
            for x in range(S):
                if m[x, y]:
                    col = L.color
                    if L.shd:
                        below = m[x, y + 2] if y + 2 < S else 0
                        below1 = m[x, y + 1] if y + 1 < S else 0
                        above = m[x, y - 1] if y > 0 else 0
                        if not below1:
                            col = shade(col, .78)
                        elif not below:
                            col = shade(col, .9)
                        elif not above:
                            col = shade(col, 1.12)
                    px[x, y] = col
        if L.outline:
            ring = []
            for y in range(S):
                for x in range(S):
                    if not m[x, y]:
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            xx, yy = x + dx, y + dy
                            if 0 <= xx < S and 0 <= yy < S and m[xx, yy]:
                                ring.append((x, y)); break
            for x, y in ring:
                px[x, y] = s.ol

    def shadow(s, dy):
        k = max(0, -dy)
        rx = max(6, 13 - k)
        a = max(30, 80 - k * 6)
        for y in (45, 46, 47):
            r = rx - (0 if y == 46 else 2)
            for x in range(24 - r, 24 + r):
                s.img.putpixel((x, y), (30, 20, 10, a))

    def px(s, x, y, c):
        x, y = round(x), round(y)
        if 0 <= x < S and 0 <= y < S:
            s.img.putpixel((x, y), c)

    def pxs(s, pts, c):
        for x, y in pts:
            s.px(x, y, c)

    def line(s, x0, y0, x1, y1, c):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        for i in range(n + 1):
            s.px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c)

    def rectpx(s, x0, y0, x1, y1, c):
        for y in range(y0, y1):
            for x in range(x0, x1):
                s.px(x, y, c)


INK = hx('#2b2118')
WHITE = hx('#ffffff')

# ---------- elemen wajah ----------

def eyes(c, lx, rx, y, mode, col=INK, hi=True):
    for x in (lx, rx):
        if mode in ('open', 'focus', 'down', 'look'):
            yy = y + (1 if mode == 'down' else 0)
            xo = 1 if mode == 'look' else 0
            c.rectpx(x - 1 + xo, yy - 1, x + 1 + xo, yy + 2, col)
            if hi and mode != 'down':
                c.px(x - 1 + xo, yy - 1, WHITE)
        elif mode == 'closed':
            c.pxs([(x - 1, y + 1), (x, y + 1), (x + 1, y + 1)], col)
        elif mode == 'sleep':
            c.pxs([(x - 2, y), (x - 1, y + 1), (x, y + 1), (x + 1, y + 1), (x + 2, y)], col)
        elif mode == 'happy':
            c.pxs([(x - 2, y + 2), (x - 1, y + 1), (x, y), (x + 1, y + 1), (x + 2, y + 2)], col)
        elif mode == 'wide':
            c.rectpx(x - 2, y - 1, x + 2, y + 3, WHITE)
            c.rectpx(x - 1, y, x + 1, y + 2, col)
            c.px(x - 2, y - 1, INK); c.px(x + 1, y - 1, INK); c.px(x - 2, y + 2, INK); c.px(x + 1, y + 2, INK)
        elif mode == 'half':
            c.pxs([(x - 1, y), (x, y), (x + 1, y)], col)
            c.pxs([(x - 1, y + 1), (x, y + 1)], col)
    if mode == 'focus':
        c.pxs([(lx - 2, y - 3), (lx - 1, y - 2), (lx, y - 2), (lx + 1, y - 2)], INK)
        c.pxs([(rx + 2, y - 3), (rx + 1, y - 2), (rx, y - 2), (rx - 1, y - 2)], INK)


def mouth(c, cx, y, mode, col=INK):
    if mode == 'smile':
        c.pxs([(cx - 2, y), (cx - 1, y + 1), (cx, y + 1), (cx + 1, y + 1), (cx + 2, y)], col)
    elif mode == 'cat':
        c.pxs([(cx, y), (cx - 1, y + 1), (cx - 2, y + 1), (cx + 1, y + 1), (cx + 2, y + 1)], col)
    elif mode == 'open':
        c.rectpx(cx - 1, y, cx + 2, y + 2, hx('#7a2e3a'))
        c.px(cx, y + 1, hx('#f08090'))
    elif mode == 'o':
        c.rectpx(cx - 1, y, cx + 1, y + 2, hx('#7a2e3a'))
    elif mode == 'flat':
        c.pxs([(cx - 1, y), (cx, y), (cx + 1, y)], col)
    elif mode == 'big':
        c.rectpx(cx - 2, y, cx + 3, y + 1, col)
        c.rectpx(cx - 1, y + 1, cx + 2, y + 3, hx('#7a2e3a'))
        c.px(cx, y + 2, hx('#f08090'))


def whiskers(c, lx, rx, y, col):
    c.pxs([(lx, y), (lx - 1, y), (lx - 2, y), (lx, y + 2), (lx - 1, y + 2), (lx - 2, y + 3)], col)
    c.pxs([(rx, y), (rx + 1, y), (rx + 2, y), (rx, y + 2), (rx + 1, y + 2), (rx + 2, y + 3)], col)


def blush(c, lx, rx, y, col):
    c.pxs([(lx, y), (lx + 1, y)], col)
    c.pxs([(rx, y), (rx - 1, y)], col)

# ---------- properti ----------

def prop_zzz(c, t):
    cols = hx('#ffffff')
    base = [(36, 10), (40, 6), (43, 3)]
    for i, (x, y) in enumerate(base):
        k = (t + i * 1.3) % 4
        if k < 3.2:
            yy = y - int(k)
            s = 2 + (i > 0)
            c.pxs([(x + a, yy) for a in range(s)] + [(x + s - 1 - a, yy + 1 + a) for a in range(s - 1)] + [(x + a, yy + s) for a in range(s)], cols)


def prop_spark(c, pts, col=hx('#fff3a0')):
    for x, y in pts:
        c.pxs([(x, y), (x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)], col)


def prop_heart(c, x, y, col=hx('#ff5f7e')):
    c.pxs([(x, y), (x + 1, y), (x + 3, y), (x + 4, y)], col)
    c.rectpx(x - 1 + 1, y + 1, x + 5, y + 2, col)
    c.rectpx(x + 1, y + 2, x + 4, y + 3, col)
    c.px(x + 2, y + 3, col)
    c.px(x + 1, y, WHITE)


def prop_ball(c, x, y, col=hx('#e0534a')):
    L = Layer(col, True, True).ell(x, y, 4, 4)
    c.paint(L)
    c.pxs([(x - 2, y - 1), (x - 1, y), (x, y + 1), (x + 1, y + 2)], shade(col, 1.3))
    c.pxs([(x - 1, y - 2), (x, y - 1), (x + 1, y), (x + 2, y + 1)], shade(col, .7))


def prop_book(c, y):
    L = Layer(hx('#f5ecd5'), True, False).rrect(8, y, 40, y + 7, 1)
    c.paint(L)
    c.rectpx(23, y, 25, y + 7, hx('#c9ba94'))
    for i in range(3):
        c.line(11, y + 2 + i, 21, y + 2 + i, hx('#b9ab88'))
        c.line(27, y + 2 + i, 37, y + 2 + i, hx('#b9ab88'))


def prop_note(c, x, y):
    c.pxs([(x, y), (x + 1, y), (x + 1, y + 1), (x + 1, y + 2), (x + 1, y + 3), (x, y + 4), (x - 1, y + 4), (x - 1, y + 3)], hx('#ffffff'))

# ---------- kerangka makhluk ----------

SPECIES = {
    'calico': dict(name='Kucing Calico', body='#fbf6ee', belly='#ffffff', a1='#e8923a', a2='#3a3036', inner='#f3a3b0', nose='#e8788a', ol='#2b2118', cheek='#f6a5b5',
                   head=(13, 10, 21), body_=(11, 9, 36), ears='point', tail='curl', face='cat', whisk='#9a8a7a'),
    'owl': dict(name='Burung Hantu Mini', body='#a77b55', belly='#f1dfc0', a1='#7d5a3c', a2='#f5c542', inner='#7d5a3c', nose='#f5a623', ol='#2a1d17', cheek='#e49a7a',
                head=(13, 10, 21), body_=(12, 10, 35), ears='tuft', tail='none', face='owl', whisk='#000000'),
    'capy': dict(name='Capybara Mini', body='#b98a5a', belly='#d8b98d', a1='#8a6238', a2='#f0a030', inner='#8a6238', nose='#4a3020', ol='#2b1d14', cheek='#d98d6a',
                 head=(13, 9, 22), body_=(13, 8, 36), ears='round', tail='none', face='capy', whisk='#000000'),
    'axo': dict(name='Axolotl', body='#f7b7c6', belly='#fde0e6', a1='#e97fa0', a2='#ffffff', inner='#e97fa0', nose='#c25a7d', ol='#3a2030', cheek='#ff8fb0',
                head=(13, 9, 22), body_=(11, 8, 36), ears='gills', tail='fin', face='axo', whisk='#000000'),
    'shiba': dict(name='Shiba Inu', body='#e0a05c', belly='#fff3df', a1='#fff3df', a2='#7a4a22', inner='#f4cfa0', nose='#2b2118', ol='#2b1d14', cheek='#f0a090',
                  head=(13, 10, 21), body_=(11, 9, 36), ears='point', tail='shibacurl', face='shiba', whisk='#000000'),
    'fox': dict(name='Rubah Kecil', body='#e8772e', belly='#fff1de', a1='#fff1de', a2='#3a2a24', inner='#3a2a24', nose='#2b2118', ol='#2b1a14', cheek='#ffb08a',
                head=(13, 9, 22), body_=(10, 9, 36), ears='tall', tail='bushy', face='fox', whisk='#000000'),
}
ORDER = ['calico', 'owl', 'capy', 'axo', 'shiba', 'fox', 'origami', 'crtbot']

ANIMS = ['idle', 'focus', 'rest', 'sleep', 'happy', 'click', 'walk']
FPS = {'walk': 10, 'idle': 5, 'focus': 6, 'rest': 9, 'sleep': 3, 'happy': 10, 'click': 9}
NFR = {'walk': 6, 'idle': 6, 'focus': 4, 'rest': 6, 'sleep': 4, 'happy': 6, 'click': 4}


def poses(anim):
    """Daftar pose per frame (dict)."""
    out = []
    n = NFR[anim]
    for i in range(n):
        p = dict(dy=0, hdy=0, eyes='open', mouth='smile', tail=math.sin(i / n * 2 * math.pi), ear=0, arml=0, armr=0, sq=0, props=[], i=i, n=n)
        if anim == 'idle':
            p['sq'] = [0, 0, 1, 1, 0, 0][i]
            p['hdy'] = [0, 0, 0, 1, 1, 0][i]
            p['eyes'] = 'closed' if i == 4 else 'open'
            p['ear'] = 1 if i == 2 else 0
        elif anim == 'focus':
            p['eyes'] = 'focus'; p['mouth'] = 'flat'; p['hdy'] = 1
            p['arml'] = 2 if i % 2 == 0 else 3
            p['armr'] = 3 if i % 2 == 0 else 2
            p['tail'] = 0.2
            p['props'] = ['book']
            if i == 3:
                p['eyes'] = 'down'
        elif anim == 'rest':
            p['dy'] = [0, -3, -5, -3, 0, 1][i]
            p['eyes'] = 'happy' if i in (2, 3) else 'look'
            p['mouth'] = 'open' if i in (1, 2, 3) else 'smile'
            p['arml'] = 1 if i in (1, 2, 3) else 0
            p['armr'] = p['arml']
            p['props'] = ['ball']
            p['tail'] = math.sin(i / n * 4 * math.pi)
        elif anim == 'sleep':
            p['dy'] = 2; p['hdy'] = [2, 2, 3, 3][i]; p['sq'] = [0, 1, 1, 0][i]
            p['eyes'] = 'sleep'; p['mouth'] = 'flat'; p['tail'] = 0.1
            p['props'] = ['zzz']
        elif anim == 'happy':
            p['dy'] = [0, -4, -7, -5, -1, 1][i]
            p['eyes'] = 'happy'; p['mouth'] = 'big' if i in (1, 2, 3, 4) else 'smile'
            p['arml'] = 1 if i in (1, 2, 3) else 0
            p['armr'] = p['arml']
            p['ear'] = 1 if i in (2, 3) else 0
            p['tail'] = math.sin(i / n * 6 * math.pi)
            p['props'] = ['spark', 'heart'] if i >= 1 else []
        elif anim == 'walk':
            p['dy'] = [0, -2, -1, 0, -2, -1][i]
            p['step'] = i % 3
            p['eyes'] = 'closed' if i == 5 else 'open'
            p['tail'] = math.sin(i / n * 4 * math.pi)
            p['sq'] = 0
        elif anim == 'click':
            p['dy'] = [0, -2, -1, 0][i]
            p['sq'] = [0, -1, 0, 1][i]
            p['eyes'] = 'wide' if i in (1, 2) else ('happy' if i == 3 else 'open')
            p['mouth'] = 'o' if i in (1, 2) else 'smile'
            p['tail'] = [0, 1, -1, 0.5][i]
            p['ear'] = 1 if i in (1, 2) else 0
            p['props'] = ['heart'] if i == 3 else []
        out.append(p)
    return out


def add_props(c, p, extra_ball_x=None):
    for pr in p['props']:
        if pr == 'zzz':
            prop_zzz(c, p['i'])
        elif pr == 'spark':
            k = p['i']
            prop_spark(c, [(8 + (k % 2), 9 + k % 3), (40 - (k % 2), 12 - k % 2), (24 + (k - 2) * 2, 2)])
        elif pr == 'heart':
            prop_heart(c, 38, 8 - (p['i'] % 3))
        elif pr == 'ball':
            bx = 40 - (0 if p['i'] < 3 else 0)
            by = 42 - [0, 2, 4, 2, 0, 0][p['i']]
            prop_ball(c, bx, by)
        elif pr == 'book':
            pass  # digambar sebelum lengan


def draw_quad(key, p):
    sp = SPECIES[key]
    ol = hx(sp['ol'])
    c = Canvas(ol)
    c.shadow(p['dy'])
    body, belly, a1, a2, inner = (hx(sp[k]) for k in ('body', 'belly', 'a1', 'a2', 'inner'))
    hrx, hry, hcy = sp['head']
    brx, bry, bcy = sp['body_']
    dy, hdy, sq = p['dy'], p['hdy'], p['sq']
    hcy = hcy + dy + hdy
    bcy = bcy + dy
    bry = bry + sq
    tail = p['tail']
    ears = sp['ears']

    # ekor (di belakang)
    if sp['tail'] in ('curl', 'shibacurl', 'bushy', 'fin'):
        T = Layer(body if sp['tail'] != 'curl' else a1, True, True)
        pts = []
        if sp['tail'] == 'curl':
            for i in range(9):
                pts.append((34 + i * 1.3 + math.sin(i * .4) * 1, bcy + 4 - i * 1.9 + tail * 1.8 * (i / 8)))
                T.ell(*pts[-1], 2.4, 2.4)
        elif sp['tail'] == 'shibacurl':
            for i in range(12):
                a = -0.4 + i / 11 * 3.6 + tail * .2
                T.ell(35 + math.cos(a) * 5 + 2, bcy + 2 - math.sin(a) * 6 - 2, 3, 3)
        elif sp['tail'] == 'bushy':
            for i in range(8):
                T.ell(34 + i * 1.5, bcy + 5 - i * 1.5 + tail * 1.5 * (i / 7), 3.8 - i * .1, 3.4)
        elif sp['tail'] == 'fin':
            T.poly([(33, bcy + 2), (44, bcy - 2 + tail * 2), (45, bcy + 6), (34, bcy + 8)])
        c.paint(T)
        if sp['tail'] == 'bushy':
            tip = Layer(hx('#fff1de'), False, False)
            tip.ell(34 + 7 * 1.5 + 1, bcy + 5 - 7 * 1.5 + tail * 1.5 + 1, 3, 3).clip(T)
            c.paint(tip)
        if sp['tail'] == 'curl':
            c.pxs([(34 + 5, bcy - 5), (35 + 5, bcy - 6)], a2)

    # telinga belakang untuk gills (di belakang kepala)
    if ears == 'gills':
        for sx in (-1, 1):
            for k, (ox, oy) in enumerate(((13, -7), (15, -1), (13, 5))):
                G = Layer(a1, True, False)
                x0 = 24 + sx * (hrx - 3)
                x1 = 24 + sx * (hrx - 3 + ox - 8 + 2 * (1 if p['ear'] else 0))
                G.ell(24 + sx * (hrx + 1 + (ox - 12) * .4 + (1 if k == 1 else 0)), hcy + oy + math.sin(p['i'] + k) * 0.8, 3.2, 2.1)
                c.paint(G)

    # kaki belakang/duduk
    for fi, fx in enumerate((17, 31)):
        lift = 2 if (p.get('step', 0) == 1 + fi) else 0
        F = Layer(belly if key != 'fox' else a2, True, False).ell(fx + (1 if lift else 0), 44 + min(dy, 0) - lift, 4.5, 2.6)
        c.paint(F)

    # tubuh
    B = Layer(body, True, True).ell(24, bcy, brx, bry)
    c.paint(B)
    BL = Layer(belly, False, False).ell(24, bcy + 2, brx - 4.5, bry - 3).clip(B)
    c.paint(BL)
    if key == 'calico':
        c.paint(Layer(a1, False, False).ell(16, bcy - 3, 6, 5).clip(B))
        c.paint(Layer(a2, False, False).ell(33, bcy - 1, 5, 6).clip(B))
    if key == 'owl':
        for r in range(3):
            for k in range(3):
                c.px(20 + k * 4 + (r % 2) * 2, bcy - 1 + r * 3, shade(belly, .8))
                c.px(21 + k * 4 + (r % 2) * 2, bcy + r * 3, shade(belly, .8))
    if key == 'shiba':
        c.paint(Layer(a2, False, False).ell(24, bcy - bry + 2, brx - 2, 3).clip(B))
    if key == 'capy':
        c.paint(Layer(a1, False, False).ell(24, bcy - bry + 3, brx - 3, 4).clip(B))

    # properti buku (di depan badan, di belakang lengan)
    if 'book' in p['props']:
        prop_book(c, 40 + dy)

    # lengan
    for side, st in ((-1, p['arml']), (1, p['armr'])):
        ax = 24 + side * 8
        if key == 'owl':
            # sayap
            ws = [0, -6, 2, 3][st]
            W = Layer(a1, True, True)
            W.poly([(ax - side * 2, bcy - 6), (ax + side * 7, bcy - 2 + ws * 1.2), (ax + side * 6, bcy + 7 + ws), (ax - side * 2, bcy + 7)])
            c.paint(W)
            continue
        if st == 0:
            A = Layer(body if key != 'fox' else a2, True, False).ell(ax, bcy + 3, 2.6, 6)
        elif st == 1:
            A = Layer(body, True, False).ell(ax + side * 3, bcy - 4, 2.6, 6)
        elif st == 2:
            A = Layer(body, True, False).ell(ax + side * (-1), bcy + 6, 3.2, 3)
        else:
            A = Layer(body, True, False).ell(ax + side * (-1), bcy + 4, 3.2, 3)
        c.paint(A)

    # kepala
    H = Layer(body, True, True).ell(24, hcy, hrx, hry)
    # telinga
    ex = p['ear']
    if ears == 'point':
        for sx in (-1, 1):
            E = Layer(body, True, False)
            E.poly([(24 + sx * (hrx - 1), hcy - 4), (24 + sx * (hrx - 2 + ex * .5), hcy - hry - 7 + (ex if sx > 0 else 0)), (24 + sx * 5, hcy - hry + 1)])
            c.paint(E)
            Ei = Layer(inner, False, False)
            Ei.poly([(24 + sx * (hrx - 3), hcy - 5), (24 + sx * (hrx - 3.5 + ex * .5), hcy - hry - 3 + (ex if sx > 0 else 0)), (24 + sx * 7, hcy - hry + 2)])
            Ei.clip(E)
            c.paint(Ei)
            if key == 'shiba':
                pass
    elif ears == 'tall':
        for sx in (-1, 1):
            E = Layer(body, True, False)
            E.poly([(24 + sx * (hrx - 1), hcy - 3), (24 + sx * (hrx - 3 + ex), hcy - hry - 11 + (ex if sx > 0 else 0)), (24 + sx * 4, hcy - hry + 1)])
            c.paint(E)
            Et = Layer(inner, False, False)
            Et.poly([(24 + sx * (hrx - 2), hcy - hry - 3), (24 + sx * (hrx - 3 + ex), hcy - hry - 11 + (ex if sx > 0 else 0)), (24 + sx * 6, hcy - hry - 4)]).clip(E)
            c.paint(Et)
    elif ears == 'round':
        for sx in (-1, 1):
            E = Layer(body, True, False).ell(24 + sx * (hrx - 3), hcy - hry + 1 - ex, 3, 3)
            c.paint(E)
            c.paint(Layer(inner, False, False).ell(24 + sx * (hrx - 3), hcy - hry + 1.5 - ex, 1.6, 1.6).clip(E))
    elif ears == 'tuft':
        for sx in (-1, 1):
            E = Layer(a1, True, False)
            E.poly([(24 + sx * (hrx - 1), hcy - 4), (24 + sx * (hrx - 1), hcy - hry - 5 + ex), (24 + sx * 5, hcy - hry + 1)])
            c.paint(E)
    c.paint(H)

    # tanda di kepala
    if key == 'calico':
        c.paint(Layer(a1, False, False).ell(16, hcy - 5, 7, 6).clip(H))
        c.paint(Layer(a2, False, False).ell(33, hcy - 3, 5, 5).clip(H))
        c.paint(Layer(belly, False, False).ell(24, hcy + 4, 6, 4).clip(H))
        c.paint(Layer(belly, False, False).rect(23, hcy - hry, 25, hcy + 1).clip(H))
    if key == 'owl':
        # piringan wajah
        for sx in (-1, 1):
            c.paint(Layer(belly, False, False).ell(24 + sx * 6, hcy + 1, 6, 6).clip(H))
        c.paint(Layer(a1, False, False).rect(0, hcy - hry, 48, hcy - 5).clip(H))
        for k in range(4):
            c.px(14 + k * 7, hcy - hry + 3 + (k % 2), shade(a1, .7))
    if key == 'capy':
        c.paint(Layer(a1, False, False).rect(0, hcy - hry, 48, hcy - 3).clip(H))
        c.paint(Layer(belly, False, False).ell(24, hcy + 5, 9, 5).clip(H))
        # jeruk yuzu di kepala
        Y = Layer(hx('#f5a623'), True, True).ell(24 + (1 if ex else 0), hcy - hry - 1, 3.5, 3)
        c.paint(Y)
        c.pxs([(24, hcy - hry - 4), (25, hcy - hry - 5)], hx('#5a9a3a'))
    if key == 'shiba':
        c.paint(Layer(a1, False, False).ell(24, hcy + 5, 9, 6).clip(H))
        c.paint(Layer(a1, False, False).ell(24, hcy - 1, 3, 9).clip(H))
        c.pxs([(17, hcy - 5), (18, hcy - 5), (30, hcy - 5), (31, hcy - 5)], a1)
        c.pxs([(17, hcy - 6), (18, hcy - 6), (30, hcy - 6), (31, hcy - 6)], a1)
    if key == 'fox':
        c.paint(Layer(a1, False, False).ell(14, hcy + 5, 7, 6).clip(H))
        c.paint(Layer(a1, False, False).ell(34, hcy + 5, 7, 6).clip(H))
        c.paint(Layer(a1, False, False).ell(24, hcy + 7, 6, 4).clip(H))
    if key == 'axo':
        c.paint(Layer(belly, False, False).ell(24, hcy + 4, 9, 5).clip(H))

    # wajah
    ey = hcy - 1 + (1 if key in ('owl',) else 0)
    lx, rx = (16, 32)
    if key == 'owl':
        lx, rx = (18, 30)
    if key == 'axo':
        lx, rx = (16, 32)
    mode = p['eyes']
    if key == 'owl':
        if mode in ('open', 'focus', 'down', 'look', 'wide'):
            for x in (lx, rx):
                c.paint(Layer(WHITE, True, False).ell(x, ey + 1, 4.6, 4.6)) if False else None
            for x in (lx, rx):
                c.rectpx(x - 3, ey - 2, x + 4, ey + 5, WHITE)
                c.rectpx(x - 2, ey - 3, x + 3, ey + 6, WHITE)
                c.rectpx(x - 4, ey - 1, x + 5, ey + 4, WHITE)
            eyes(c, lx, rx, ey, 'open' if mode != 'wide' else 'wide', INK)
            if mode == 'wide':
                pass
        else:
            eyes(c, lx, rx, ey + 1, mode, INK)
    elif key == 'capy':
        eyes(c, lx, rx, ey - 1, 'half' if mode == 'open' else mode, INK)
    elif key == 'shiba':
        eyes(c, 17, 31, ey, mode, INK)
    else:
        eyes(c, lx, rx, ey, mode, INK)

    nose = hx(sp['nose'])
    f = sp['face']
    if f == 'cat':
        c.rectpx(23, hcy + 2, 26, hcy + 4, nose)
        mouth(c, 24, hcy + 5, 'cat' if p['mouth'] in ('smile', 'flat') else p['mouth'])
        whiskers(c, 11, 36, hcy + 2, hx(sp['whisk']))
        blush(c, 12, 35, hcy + 3, hx(sp['cheek']))
    elif f == 'shiba':
        c.rectpx(23, hcy + 2, 26, hcy + 4, nose)
        c.px(24, hcy + 4, nose)
        mouth(c, 24, hcy + 5, 'cat' if p['mouth'] in ('smile', 'flat') else p['mouth'])
        blush(c, 12, 35, hcy + 3, hx(sp['cheek']))
    elif f == 'fox':
        c.rectpx(23, hcy + 3, 26, hcy + 5, nose)
        mouth(c, 24, hcy + 6, 'cat' if p['mouth'] in ('smile', 'flat') else p['mouth'])
        blush(c, 11, 36, hcy + 3, hx(sp['cheek']))
    elif f == 'capy':
        c.rectpx(21, hcy + 3, 28, hcy + 5, nose)
        c.px(22, hcy + 3, shade(nose, 1.5)); c.px(27, hcy + 3, shade(nose, 1.5))
        mouth(c, 24, hcy + 6, 'smile' if p['mouth'] in ('smile', 'flat') else p['mouth'])
        blush(c, 11, 36, hcy + 2, hx(sp['cheek']))
    elif f == 'owl':
        c.pxs([(23, ey + 4), (24, ey + 4), (25, ey + 4), (24, ey + 5), (24, ey + 6)], nose)
        c.rectpx(23, ey + 3, 26, ey + 5, nose)
        c.rectpx(23, ey + 5, 26, ey + 6, shade(nose, .75))
        blush(c, 12, 35, ey + 5, hx(sp['cheek']))
    elif f == 'axo':
        mouth(c, 24, hcy + 3, 'smile' if p['mouth'] in ('smile', 'flat') else p['mouth'])
        blush(c, 11, 36, hcy + 2, hx(sp['cheek']))
        c.pxs([(8, hcy - 5), (9, hcy - 6), (39, hcy - 5), (38, hcy - 6)], hx('#e97fa0'))

    add_props(c, p)
    return c.img


# ---------- burung origami ----------

def draw_origami(p):
    ol = hx('#24344d')
    c = Canvas(ol)
    c.shadow(p['dy'])
    paper, sh1, sh2, accent = hx('#f6f3ea'), hx('#cfe0f3'), hx('#7fb5e6'), hx('#f2a03d')
    dy, hdy, sq = p['dy'], p['hdy'], p['sq']
    flap = [0, -5, 3, 6][p['arml']] if p['arml'] < 4 else 0
    tail = p['tail']
    # ekor
    c.paint(Layer(sh2, True, False).poly([(30, 34 + dy), (44, 28 + dy + tail * 2), (44, 36 + dy + tail), (31, 40 + dy)]))
    # sayap belakang
    c.paint(Layer(sh2, True, False).poly([(22, 28 + dy), (10, 18 + dy + flap), (20, 36 + dy)]))
    # badan
    B = Layer(paper, True, False).poly([(10, 35 + dy), (24, 22 + dy), (38, 33 + dy), (28, 44 + dy - sq * -1), (16, 44 + dy)])
    c.paint(B)
    c.paint(Layer(sh1, False, False).poly([(24, 22 + dy), (38, 33 + dy), (28, 44 + dy), (24, 36 + dy)]).clip(B))
    c.paint(Layer(sh2, False, False).poly([(10, 35 + dy), (24, 36 + dy), (16, 44 + dy)]).clip(B))
    c.line(24, 22 + dy, 24, 36 + dy, shade(sh2, .9))
    # kaki
    for fx in (19, 27):
        c.rectpx(fx, 44 + dy, fx + 1, 46, accent)
    # leher dan kepala
    hy = 17 + dy + hdy
    c.paint(Layer(paper, True, False).poly([(16, 28 + dy), (20, hy + 2), (28, hy + 2), (31, 28 + dy)]))
    c.paint(Layer(sh1, False, False).poly([(24, hy + 2), (28, hy + 2), (31, 28 + dy), (24, 28 + dy)]))
    H = Layer(paper, True, True).poly([(14, hy + 6), (20, hy - 6), (32, hy - 6), (36, hy + 6), (25, hy + 12)])
    c.paint(H)
    c.paint(Layer(sh1, False, False).poly([(25, hy - 6), (32, hy - 6), (36, hy + 6), (25, hy + 12)]).clip(H))
    c.paint(Layer(sh2, False, False).poly([(20, hy - 6), (25, hy - 12 - p['ear']), (32, hy - 6)]))
    c.line(25, hy - 6, 25, hy + 12, shade(sh2, .9))
    # paruh
    c.paint(Layer(accent, True, False).poly([(34, hy + 2), (44, hy + 5), (35, hy + 8)]))
    # wajah
    mode = p['eyes']
    eyes(c, 20, 30, hy + 1, mode, INK)
    blush(c, 17, 33, hy + 5, hx('#f4a6b8'))
    if p['mouth'] in ('open', 'o', 'big'):
        c.rectpx(36, hy + 5, 39, hy + 7, hx('#7a2e3a'))
    # sayap depan
    W = Layer(sh2, True, True).poly([(20, 28 + dy), (34 + 0, 17 + dy + flap * 1.2), (36, 31 + dy), (24, 38 + dy)])
    if p['arml'] >= 2:
        W = Layer(sh2, True, True).poly([(20, 28 + dy), (32, 26 + dy), (34, 36 + dy), (22, 38 + dy)])
    c.paint(W)
    c.line(24, 31 + dy, 33, 21 + dy + int(flap), shade(sh2, .8))
    if 'book' in p['props']:
        prop_book(c, 40 + dy)
    add_props(c, p)
    return c.img


# ---------- CRT bot ----------

def draw_crt(p):
    ol = hx('#1f2327')
    c = Canvas(ol)
    c.shadow(p['dy'])
    shell, dark = hx('#d9d3bf'), hx('#1a261c')
    green, amber = hx('#7dff9b'), hx('#ffc24b')
    dy, hdy, sq = p['dy'], p['hdy'], p['sq']
    t = p['i']
    # antena
    c.line(24, 8 + dy + hdy, 24, 4 + dy + hdy, ol)
    tip = amber if (t % 2 == 0 or p['eyes'] in ('wide', 'happy')) else hx('#8a6a2a')
    c.rectpx(23, 2 + dy + hdy, 26, 5 + dy + hdy, tip)
    # kaki
    for fx in (16, 29):
        c.paint(Layer(hx('#8c8672'), True, False).rect(fx, 42 + dy // 2 + 0, fx + 4, 46))
    # badan
    B = Layer(shell, True, True).rrect(14, 33 + dy, 34, 44 + dy + sq * -0, 3)
    c.paint(B)
    c.rectpx(17, 36 + dy, 20, 39 + dy, hx('#d2452b'))
    c.rectpx(22, 36 + dy, 25, 39 + dy, hx('#8c8672'))
    c.rectpx(27, 36 + dy, 30, 39 + dy, hx('#8c8672'))
    # lengan
    for side, st in ((-1, p['arml']), (1, p['armr'])):
        ax = 24 + side * 12
        y0 = 34 + dy
        if st == 1:
            y0 = 26 + dy
        if st >= 2:
            y0 = 38 + dy - (st - 2) * 2
        c.paint(Layer(hx('#8c8672'), True, False).rrect(ax - 2, y0, ax + 2, y0 + 7, 1))
    # kepala (layar CRT)
    hy = 21 + dy + hdy
    H = Layer(shell, True, True).rrect(8, hy - 13, 40, hy + 12, 5)
    c.paint(H)
    S1 = Layer(dark, True, False).rrect(11, hy - 10, 37, hy + 8, 4)
    c.paint(S1)
    # glow + scanline
    for y in range(hy - 10, hy + 8):
        if y % 2 == 0:
            for x in range(12, 37):
                px = c.img.getpixel((x, y))
                if px[3] and px[:3] == dark[:3]:
                    c.img.putpixel((x, y), shade(dark, 1.35))
    c.px(12, hy - 9, hx('#4a6a52')); c.px(13, hy - 10, hx('#4a6a52'))
    mode = p['eyes']
    g = green
    ex1, ex2, ey = 18, 30, hy - 3
    if mode in ('open', 'look', 'down'):
        c.rectpx(ex1 - 1, ey, ex1 + 2, ey + 4, g); c.rectpx(ex2 - 1, ey, ex2 + 2, ey + 4, g)
        if mode == 'look':
            c.rectpx(ex1 + 1, ey, ex1 + 2, ey + 4, dark); c.rectpx(ex2 + 1, ey, ex2 + 2, ey + 4, dark)
    elif mode == 'focus':
        c.pxs([(ex1 - 2, ey), (ex1 - 1, ey + 1), (ex1, ey + 2), (ex1 - 1, ey + 3), (ex1 - 2, ey + 4)], g)
        c.pxs([(ex2 + 3, ey), (ex2 + 2, ey + 1), (ex2 + 1, ey + 2), (ex2 + 2, ey + 3), (ex2 + 3, ey + 4)], g)
        c.rectpx(ex1 + 2, ey + 1, ex2 - 1, ey + 2, hx('#3d8a52'))
    elif mode in ('closed', 'sleep', 'half'):
        c.rectpx(ex1 - 2, ey + 2, ex1 + 3, ey + 3, g); c.rectpx(ex2 - 2, ey + 2, ex2 + 3, ey + 3, g)
    elif mode == 'happy':
        for x in (ex1, ex2):
            c.pxs([(x - 2, ey + 3), (x - 1, ey + 2), (x, ey + 1), (x + 1, ey + 2), (x + 2, ey + 3)], g)
    elif mode == 'wide':
        for x in (ex1, ex2):
            c.rectpx(x - 2, ey - 1, x + 3, ey + 5, g)
            c.rectpx(x - 1, ey, x + 2, ey + 4, dark)
            c.rectpx(x, ey + 1, x + 1, ey + 3, g)
    my = hy + 3
    if p['mouth'] in ('smile', 'cat'):
        c.pxs([(21, my), (22, my + 1), (23, my + 1), (24, my + 1), (25, my + 1), (26, my + 1), (27, my)], g)
    elif p['mouth'] in ('open', 'big'):
        c.rectpx(21, my, 28, my + 3, g); c.rectpx(22, my + 1, 27, my + 2, dark)
    elif p['mouth'] == 'o':
        c.rectpx(23, my, 26, my + 3, g); c.rectpx(24, my + 1, 25, my + 2, dark)
    else:
        c.rectpx(22, my + 1, 27, my + 2, g)
    if mode == 'sleep':
        pass
    # tombol kecil di dagu
    c.rectpx(33, hy + 9, 36, hy + 11, hx('#d2452b'))
    c.rectpx(10, hy + 9, 13, hy + 11, hx('#8c8672'))
    if 'book' in p['props']:
        prop_book(c, 41 + dy)
    add_props(c, p)
    return c.img


# ---------- aksesori ----------

HEAD_GEOM = {  # cx, top y, half width, eyeY, neckY
    'calico': (24, 11, 13, 21, 30), 'owl': (24, 11, 13, 22, 30), 'capy': (24, 13, 13, 22, 30),
    'axo': (24, 13, 13, 22, 30), 'shiba': (24, 11, 13, 21, 30), 'fox': (24, 13, 13, 22, 30),
    'origami': (25, 5, 11, 18, 28), 'crtbot': (24, 8, 16, 18, 33),
}


def draw_accessory(key, acc):
    cx, top, hw, ey, neck = HEAD_GEOM[key]
    c = Canvas(INK)
    if acc == 'party':
        c.paint(Layer(hx('#ff6fa1'), True, True).poly([(cx - 6, top + 2), (cx, top - 12), (cx + 6, top + 2)]))
        for k in range(3):
            c.px(cx - 3 + k * 3, top - 2 - k, hx('#fff3a0'))
        c.paint(Layer(hx('#fff3a0'), True, False).ell(cx, top - 13, 2, 2))
    elif acc == 'crown':
        c.paint(Layer(hx('#f7c948'), True, True).poly([(cx - 8, top + 2), (cx - 8, top - 7), (cx - 4, top - 3), (cx, top - 9), (cx + 4, top - 3), (cx + 8, top - 7), (cx + 8, top + 2)]))
        c.px(cx, top - 3, hx('#e0534a')); c.px(cx - 5, top - 1, hx('#4aa3e0')); c.px(cx + 5, top - 1, hx('#4aa3e0'))
    elif acc == 'beanie':
        c.paint(Layer(hx('#4aa3a0'), True, True).ell(cx, top + 2, 11, 7).clip(Layer(0, False).rect(0, 0, 48, top + 5)))
        c.paint(Layer(hx('#f4efe0'), True, False).rect(cx - 12, top + 3, cx + 12, top + 6))
        c.paint(Layer(hx('#f4efe0'), True, False).ell(cx, top - 6, 3, 3))
        for k in range(6):
            c.px(cx - 10 + k * 4, top + 4, shade(hx('#f4efe0'), .8))
    elif acc == 'flower':
        px_, py_ = cx + 8, top + 3
        for dx, dy in ((0, -3), (3, 0), (0, 3), (-3, 0)):
            c.paint(Layer(hx('#ff8fb8'), True, False).ell(px_ + dx, py_ + dy, 2.5, 2.5))
        c.paint(Layer(hx('#ffd84a'), True, False).ell(px_, py_, 2, 2))
    elif acc == 'glasses':
        for x in (ey and cx - 8, cx + 8):
            pass
        for x in (cx - 8, cx + 8):
            c.rectpx(x - 3, ey - 3, x + 4, ey + 4, INK)
            c.rectpx(x - 2, ey - 2, x + 3, ey + 3, (255, 255, 255, 70))
            c.px(x - 2, ey - 2, (255, 255, 255, 230))
        c.rectpx(cx - 4, ey - 1, cx + 5, ey, INK)
    elif acc == 'sunglasses':
        for x in (cx - 8, cx + 8):
            c.rectpx(x - 4, ey - 3, x + 5, ey + 3, INK)
            c.rectpx(x - 3, ey - 2, x + 4, ey + 2, hx('#222a44'))
            c.px(x - 3, ey - 2, hx('#8a96c8')); c.px(x - 2, ey - 2, hx('#8a96c8'))
        c.rectpx(cx - 4, ey - 2, cx + 5, ey - 1, INK)
    elif acc == 'scarf':
        c.paint(Layer(hx('#d2452b'), True, True).rrect(cx - 11, neck - 3, cx + 11, neck + 3, 2))
        c.paint(Layer(hx('#d2452b'), True, True).rect(cx + 4, neck + 1, cx + 9, neck + 11))
        for k in range(4):
            c.px(cx - 9 + k * 5, neck - 1, hx('#f6dcc0'))
            c.px(cx + 5 + (k % 2) * 3, neck + 4 + k * 2, hx('#f6dcc0'))
    elif acc == 'bowtie':
        c.paint(Layer(hx('#3f5fb5'), True, True).poly([(cx, neck + 1), (cx - 7, neck - 3), (cx - 7, neck + 5)]))
        c.paint(Layer(hx('#3f5fb5'), True, True).poly([(cx, neck + 1), (cx + 7, neck - 3), (cx + 7, neck + 5)]))
        c.paint(Layer(hx('#f7c948'), True, False).rect(cx - 1, neck - 1, cx + 2, neck + 3))
    elif acc == 'headphones':
        for sx in (-1, 1):
            c.paint(Layer(hx('#d2452b'), True, True).rrect(cx + sx * (hw + 1) - 3, ey - 4, cx + sx * (hw + 1) + 3, ey + 4, 2))
        arc = Layer(INK, False, False)
        arc.ell(cx, top + 8, hw + 2, 11)
        inner = Layer(INK, False, False).ell(cx, top + 9, hw, 10)
        arc.m = ImageChops.subtract(arc.m, inner.m)
        arc.m = ImageChops.multiply(arc.m, Layer(0, False).rect(0, 0, 48, top + 8).m)
        c.paint(arc)
    return c.img


ACCESSORIES = ['party', 'crown', 'beanie', 'flower', 'glasses', 'sunglasses', 'scarf', 'bowtie', 'headphones']

HEAD_DY_FIELD = {}


def render_pet(key):
    d = os.path.join(OUT, key)
    os.makedirs(d, exist_ok=True)
    sheet = Image.new('RGBA', (S * 6, S * len(ANIMS)), (0, 0, 0, 0))
    meta = {'id': key, 'size': S, 'anims': {}, 'headDy': {}}
    for r, a in enumerate(ANIMS):
        ps = poses(a)
        meta['anims'][a] = {'row': r, 'frames': len(ps), 'fps': FPS[a]}
        hd = []
        for i, p in enumerate(ps):
            if key == 'origami':
                im = draw_origami(p)
            elif key == 'crtbot':
                im = draw_crt(p)
            else:
                im = draw_quad(key, p)
            sheet.paste(im, (i * S, r * S))
            hd.append(p['dy'] + p['hdy'])
        meta['headDy'][a] = hd
    sheet.save(os.path.join(d, 'sheet.png'))
    meta['name'] = SPECIES[key]['name'] if key in SPECIES else {'origami': 'Burung Origami', 'crtbot': 'Mini CRT-Bot'}[key]
    meta['accessories'] = ACCESSORIES
    with open(os.path.join(d, 'meta.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    for acc in ACCESSORIES:
        draw_accessory(key, acc).save(os.path.join(d, f'acc-{acc}.png'))


if __name__ == '__main__':
    for k in ORDER:
        render_pet(k)
        print('ok', k)
    # pratinjau
    prev = Image.new('RGBA', (S * 6 * 2, S * 6 * 2 // 1), (255, 244, 220, 255))
