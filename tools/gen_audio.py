#!/usr/bin/env python3
"""Sintesis SFX foley dan ambient loop Peg-Dock. Semua suara dibuat dengan kode (CC0).
Jalankan: python3 tools/gen_audio.py   (butuh numpy, scipy, ffmpeg)"""
import os, subprocess, tempfile, wave
import numpy as np
from scipy import signal

SR = 44100
rng = np.random.default_rng(7)
ROOT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')


def t_(d):
    return np.arange(int(d * SR)) / SR


def noise(d):
    return rng.standard_normal(int(d * SR))


def bp(x, lo, hi, order=2, sr=SR):
    hi = min(hi, sr / 2 - 100)
    sos = signal.butter(order, [lo, hi], btype='band', fs=sr, output='sos')
    return signal.sosfilt(sos, x)


def lp(x, f, order=2, sr=SR):
    return signal.sosfilt(signal.butter(order, f, btype='low', fs=sr, output='sos'), x)


def hp(x, f, order=2, sr=SR):
    return signal.sosfilt(signal.butter(order, f, btype='high', fs=sr, output='sos'), x)


def env(n, a=0.005, d=0.1, curve=4.0):
    """attack linear a detik, lalu peluruhan eksponensial d detik"""
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-curve * t / max(d, 1e-3))
    return e


def place(buf, x, at):
    i = int(at * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[:j - i]


def tone(f, d, harm=(1,), amps=(1,), phase=0):
    t = t_(d)
    if np.isscalar(f):
        ph = 2 * np.pi * f * t
    else:
        ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.zeros_like(t)
    for h, a in zip(harm, amps):
        y += a * np.sin(h * ph + phase)
    return y


def norm(x, peak=0.8):
    m = np.max(np.abs(x)) + 1e-9
    return x / m * peak


def fade(x, a=0.002, b=0.01):
    n = len(x)
    x = x.copy()
    ia, ib = min(int(a * SR), n // 3), min(int(b * SR), n // 3)
    if ia: x[:ia] *= np.linspace(0, 1, ia)
    if ib: x[-ib:] *= np.linspace(1, 0, ib)
    return x


def thump(f0, d, f1=None, amp=1.0, curve=9):
    f1 = f1 or f0 * .5
    t = t_(d)
    f = f1 + (f0 - f1) * np.exp(-t * 30)
    return amp * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-curve * t / d)


def resonant_tap(f, d=0.05, q=1.0, amp=1.0):
    n = noise(d + 0.01)[:int(d * SR)]
    n = bp(n, f * .7, f * 1.4)
    return amp * n * env(len(n), 0.0005, d, 6)


def bell(f, d=1.6, amp=1.0, inharm=(1, 2.0, 2.76, 5.4), amps=(1, .45, .25, .08)):
    t = t_(d)
    y = np.zeros_like(t)
    for h, a in zip(inharm, amps):
        y += a * np.sin(2 * np.pi * f * h * t) * np.exp(-t * (2.2 + h * 1.3) / d * 2)
    y *= np.minimum(1, t / 0.003)
    return amp * y


SFX = {}


def reg(name, gain=0.8):
    def deco(fn):
        SFX[name] = (fn, gain)
        return fn
    return deco


@reg('pencil', .55)
def _():
    b = np.zeros(int(.42 * SR))
    for k, (at, d) in enumerate(((0.0, .13), (.11, .12), (.22, .17))):
        n = bp(noise(d), 2200 + k * 300, 7500)
        mod = 0.6 + 0.4 * np.sin(2 * np.pi * (38 + k * 9) * t_(d))
        n *= mod * np.sin(np.pi * np.linspace(0, 1, len(n))) ** 0.7
        place(b, n * (0.7 + 0.1 * k), at)
    place(b, resonant_tap(1500, .04, amp=.5), 0.005)
    return b


@reg('check', .75)
def _():
    b = np.zeros(int(.3 * SR))
    n = bp(noise(.16), 2500, 8000)
    n *= (0.7 + 0.3 * np.sin(2 * np.pi * 55 * t_(.16))) * np.sin(np.pi * np.linspace(0, 1, len(n))) ** .8
    place(b, n * .8, 0)
    place(b, resonant_tap(900, .06, amp=1.1), .15)
    place(b, thump(220, .07, amp=.35), .15)
    return b


@reg('uncheck', .6)
def _():
    n = lp(noise(.14), 1800)
    n *= np.sin(np.pi * np.linspace(0, 1, len(n)))
    b = np.zeros(int(.22 * SR))
    place(b, n, 0)
    place(b, resonant_tap(600, .05, amp=.5), .1)
    return b


@reg('paper-stick', .8)
def _():
    b = np.zeros(int(.3 * SR))
    pat = bp(noise(.12), 400, 3500) * env(int(.12 * SR), .004, .05, 5)
    place(b, pat * 1.0, 0)
    place(b, thump(150, .1, 80, .7), 0)
    cr = hp(noise(.1), 3000) * env(int(.1 * SR), .002, .06, 5) * (rng.random(int(.1 * SR)) > .6)
    place(b, cr * .35, .03)
    return b


@reg('paper-peel', .7)
def _():
    d = .28
    n = bp(noise(d), 1500, 9000)
    am = (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * np.cumsum(np.linspace(40, 90, int(d * SR))) / SR))) * np.linspace(.4, 1, int(d * SR)) * (np.linspace(1, 0, int(d * SR)) ** .5)
    return n * am


@reg('paper-crumple', .7)
def _():
    d = .45
    n = hp(noise(d), 1800)
    gate = (rng.random(int(d * SR)) > .93).astype(float)
    gate = np.convolve(gate, env(int(.01 * SR), .0005, .008, 5), 'same')
    gate += 0.15 * (np.abs(lp(noise(d), 30)) > 0.4)
    return n * np.clip(gate, 0, 1.0) * np.linspace(1, .2, int(d * SR))


@reg('lift', .45)
def _():
    d = .12
    n = bp(noise(d), 800, 5000) * np.sin(np.pi * np.linspace(0, 1, int(d * SR))) ** 1.3
    return n


@reg('drop', .7)
def _():
    b = np.zeros(int(.22 * SR))
    place(b, thump(130, .13, 70, .9), 0)
    place(b, bp(noise(.07), 500, 3000) * env(int(.07 * SR), .002, .03, 5) * .6, 0)
    return b


@reg('click', .9)
def _():
    b = np.zeros(int(.2 * SR))
    place(b, resonant_tap(2100, .03, amp=1.0), 0)
    place(b, thump(320, .05, 200, .8), 0)
    place(b, resonant_tap(1500, .025, amp=.6), .075)
    place(b, thump(240, .04, 150, .4), .075)
    return b


@reg('knob', .6)
def _():
    b = np.zeros(int(.3 * SR))
    for i in range(4):
        place(b, resonant_tap(1300 + i * 60, .02, amp=.7 - i * .1), i * .06)
        place(b, thump(200, .03, 150, .3), i * .06)
    return b


@reg('page-flip', .7)
def _():
    d = .5
    n = bp(noise(d), 600, 8000)
    e = np.sin(np.pi * np.linspace(0, 1, int(d * SR))) ** 2.2
    flutter = 0.7 + 0.3 * np.sin(2 * np.pi * np.cumsum(np.linspace(30, 80, int(d * SR))) / SR)
    b = n * e * flutter
    place(b, thump(110, .1, 70, .5), .38)
    return b


@reg('book-open', .8)
def _():
    b = np.zeros(int(.7 * SR))
    place(b, thump(95, .18, 60, 1.0), 0)
    place(b, bp(noise(.2), 300, 2500) * env(int(.2 * SR), .005, .08, 5) * .5, 0)
    place(b, SFX['page-flip'][0]() * .6, .12)
    return b


@reg('stamp', .85)
def _():
    b = np.zeros(int(.3 * SR))
    place(b, thump(170, .15, 70, 1.0), 0)
    place(b, bp(noise(.06), 800, 4000) * env(int(.06 * SR), .002, .03, 5) * .7, 0)
    return b


@reg('chime', .7)
def _():
    b = np.zeros(int(2.4 * SR))
    for i, f in enumerate((523.25, 659.25, 783.99, 1046.5)):
        place(b, bell(f, 1.8, .7 - i * .06), i * .22)
    return b


@reg('chime-soft', .6)
def _():
    b = np.zeros(int(1.8 * SR))
    for i, f in enumerate((783.99, 587.33)):
        place(b, bell(f, 1.4, .8), i * .3)
    return b


@reg('coin', .65)
def _():
    b = np.zeros(int(.5 * SR))
    place(b, bell(1318.5, .35, .8, (1, 2.0, 3.0), (1, .3, .1)), 0)
    place(b, bell(1975.5, .45, .9, (1, 2.0, 3.0), (1, .3, .1)), .07)
    return b


@reg('unlock', .7)
def _():
    b = np.zeros(int(1.2 * SR))
    for i, f in enumerate((659.25, 830.6, 987.77, 1318.5, 1661.2)):
        place(b, bell(f, .7, .6, (1, 2.0, 4.0), (1, .3, .1)), i * .07)
    place(b, hp(noise(.5), 6000) * env(int(.5 * SR), .05, .3, 4) * .06, .05)
    return b


@reg('whoosh-open', .55)
def _():
    d = .32
    n = noise(d)
    sw = np.linspace(500, 3500, int(d * SR))
    out = np.zeros_like(n)
    # sapuan band-pass sederhana: blok kecil
    blk = 512
    for i in range(0, len(n) - blk, blk):
        f = sw[i]
        out[i:i + blk] = bp(n[i:i + blk + 0], f * .7, f * 1.3, 1)
    return out * np.sin(np.pi * np.linspace(0, 1, len(out))) ** 1.5


@reg('whoosh-close', .5)
def _():
    return SFX['whoosh-open'][0]()[::-1] * .8


@reg('theme', .6)
def _():
    b = np.zeros(int(.9 * SR))
    place(b, SFX['whoosh-open'][0]() * .6, 0)
    for i, f in enumerate((880, 1174.7, 1568)):
        place(b, bell(f, .6, .35, (1, 2.0, 3.0), (1, .25, .08)), .1 + i * .07)
    return b


@reg('error', .6)
def _():
    b = np.zeros(int(.4 * SR))
    place(b, thump(220, .14, 160, .9), 0)
    place(b, thump(165, .18, 120, .9), .12)
    return b


@reg('pop', .7)
def _():
    d = .09
    f = 250 + 900 * (1 - np.exp(-t_(d) * 45))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(int(d * SR), .002, .05, 5)


@reg('tape', .5)
def _():
    d = .16
    n = bp(noise(d), 2500, 9000)
    return n * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 90 * t_(d)))) * np.linspace(1, .3, int(d * SR))


@reg('key', .55)
def _():
    b = np.zeros(int(.09 * SR))
    place(b, resonant_tap(1800, .02, amp=.9), 0)
    place(b, thump(260, .04, 160, .5), 0)
    return b


@reg('hover', .12)
def _():
    return resonant_tap(2600, .012, amp=1)


@reg('capture-open', .7)
def _():
    b = np.zeros(int(.4 * SR))
    place(b, SFX['pop'][0]() * .8, 0)
    place(b, SFX['whoosh-open'][0]()[:int(.25 * SR)] * .4, 0.02)
    return b


@reg('capture-send', .7)
def _():
    b = np.zeros(int(.5 * SR))
    place(b, SFX['whoosh-close'][0]()[:int(.3 * SR)] * .5, 0)
    place(b, resonant_tap(1200, .04, amp=.8), .2)
    place(b, bell(1568, .3, .4, (1, 2.0), (1, .2)), .24)
    return b


@reg('radio-start', .7)
def _():
    b = np.zeros(int(.6 * SR))
    place(b, SFX['click'][0](), 0)
    st = bp(noise(.35), 1500, 6000) * np.sin(np.pi * np.linspace(0, 1, int(.35 * SR))) * (0.4 + 0.6 * np.abs(np.sin(2 * np.pi * 7 * t_(.35))))
    place(b, st * .25, .06)
    return b


@reg('shutter', .8)
def _():
    b = np.zeros(int(.3 * SR))
    place(b, resonant_tap(2400, .03, amp=1), 0)
    place(b, thump(300, .05, 180, .7), 0)
    place(b, resonant_tap(1700, .035, amp=.9), .09)
    place(b, thump(220, .06, 140, .6), .09)
    return b


@reg('tick', .4)
def _():
    return resonant_tap(1800, .015, amp=1)


# ---- suara pet ----

def voice(f0, f1, d, vib=0.0, harm=(1, 2, 3), amps=(1, .4, .15), form=None):
    t = t_(d)
    f = f0 + (f1 - f0) * np.sin(np.pi * t / d) + (f1 - f0) * 0
    f = np.linspace(f0, f1, len(t)) if form == 'lin' else f
    f = f * (1 + vib * np.sin(2 * np.pi * 6 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = sum(a * np.sin(h * ph) for h, a in zip(harm, amps))
    return y * np.sin(np.pi * t / d) ** .7


@reg('pet-calico', .6)
def _():
    y = voice(520, 880, .38, .02)
    return bp(y, 400, 3500, 1)


@reg('pet-owl', .6)
def _():
    b = np.zeros(int(.7 * SR))
    place(b, voice(380, 330, .22, .01, (1, 2), (1, .3)), 0)
    place(b, voice(360, 300, .3, .01, (1, 2), (1, .3)), .3)
    return b


@reg('pet-capy', .6)
def _():
    y = voice(300, 460, .22, .05, (1, 2, 3, 4), (1, .6, .4, .2))
    return lp(y, 2500)


@reg('pet-axo', .6)
def _():
    b = np.zeros(int(.4 * SR))
    for i in range(3):
        place(b, SFX['pop'][0]() * (.8 - i * .15), i * .09)
    return b


@reg('pet-shiba', .6)
def _():
    b = np.zeros(int(.4 * SR))
    place(b, voice(700, 520, .11, 0, (1, 2, 3), (1, .6, .3)), 0)
    place(b, voice(760, 540, .13, 0, (1, 2, 3), (1, .6, .3)), .16)
    return b


@reg('pet-fox', .6)
def _():
    b = np.zeros(int(.4 * SR))
    place(b, voice(900, 1500, .12, .03, (1, 2), (1, .3)), 0)
    place(b, voice(1400, 1000, .16, .03, (1, 2), (1, .3)), .13)
    return b


@reg('pet-origami', .55)
def _():
    b = SFX['paper-crumple'][0]()[:int(.18 * SR)] * .6
    b = np.concatenate([b, np.zeros(int(.3 * SR))])
    place(b, voice(1800, 2400, .1, .02, (1,), (1,)) * .5, .14)
    place(b, voice(2200, 1900, .1, .02, (1,), (1,)) * .5, .27)
    return b


@reg('pet-crtbot', .5)
def _():
    b = np.zeros(int(.4 * SR))
    for i, f in enumerate((880, 1320, 1100)):
        t = t_(.07)
        place(b, np.sign(np.sin(2 * np.pi * f * t)) * .4 * env(len(t), .001, .06, 4), i * .09)
    return lp(b, 5000)


# ---------- ambient ----------

def loopify(x, xf):
    """buat loop mulus dengan crossfade ekor ke kepala"""
    n = len(x) - xf
    head, tail = x[:xf], x[n:]
    w = np.linspace(0, 1, xf)
    out = x[:n].copy()
    out[:xf] = head * np.sqrt(w) + tail * np.sqrt(1 - w)
    return out


def amb_rain(dur=28, sr=32000):
    n = int((dur + 3) * sr)
    base = bp(rng.standard_normal(n), 1200, 9000, 2, sr)
    base *= 0.55 + 0.45 * lp(rng.standard_normal(n), 0.6, 1, sr) / 3
    rumble = lp(rng.standard_normal(n), 220, 2, sr) * 0.8
    drops = np.zeros(n)
    for _ in range(int(dur * 42)):
        at = rng.integers(0, n - 1500)
        f = rng.uniform(1800, 5200)
        L = 900
        t = np.arange(L) / sr
        drops[at:at + L] += np.sin(2 * np.pi * f * t * (1 + 0.5 * np.exp(-t * 60))) * np.exp(-t * rng.uniform(150, 400)) * rng.uniform(.2, 1)
    drops = hp(drops, 800, 2, sr)
    x = base * .75 + rumble * .35 + drops * .6
    return norm(loopify(x, int(3 * sr)), .6), sr


def amb_brown(dur=24, sr=32000):
    n = int((dur + 3) * sr)
    w = rng.standard_normal(n)
    b = signal.lfilter([1], [1, -0.985], w)
    b = hp(b, 25, 2, sr)
    b = lp(b, 1800, 2, sr)
    return norm(loopify(b, int(3 * sr)), .6), sr


def amb_cafe(dur=30, sr=32000):
    n = int((dur + 4) * sr)
    # gumaman: derau berformant, dimodulasi laju suku kata
    babble = np.zeros(n)
    for k in range(7):
        base = rng.standard_normal(n)
        f = rng.uniform(250, 700)
        v = bp(base, f, f * 2.6, 2, sr) + .6 * bp(base, f * 2.4, f * 4, 2, sr)
        rate = rng.uniform(2.5, 5)
        m = lp(rng.standard_normal(n), rate, 2, sr)
        m = np.clip(m / (np.std(m) * 2) + .4, 0, 1) ** 1.4
        babble += v * m * rng.uniform(.5, 1)
    babble = lp(babble, 3200, 2, sr)
    room = lp(rng.standard_normal(n), 400, 2, sr) * 0.6
    clinks = np.zeros(n)
    for _ in range(int(dur / 2.2)):
        at = rng.integers(0, n - 12000)
        f = rng.choice([2400, 3100, 3700, 4400])
        L = 9000
        t = np.arange(L) / sr
        c = (np.sin(2 * np.pi * f * t) + .5 * np.sin(2 * np.pi * f * 2.76 * t)) * np.exp(-t * rng.uniform(25, 60)) * rng.uniform(.15, .5)
        clinks[at:at + L] += c
    steam = np.zeros(n)
    for _ in range(int(dur / 14) + 1):
        at = rng.integers(0, n - 40000)
        L = 24000
        e = np.sin(np.pi * np.arange(L) / L) ** 2
        steam[at:at + L] += hp(rng.standard_normal(L), 3500, 2, sr) * e * .25
    x = babble * 1.0 + room * .5 + clinks * .5 + steam
    return norm(loopify(x, int(4 * sr)), .55), sr


# ---------- keluaran ----------

def write_ogg(path, x, sr, q=4):
    x = np.clip(x, -1, 1)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        tmp = f.name
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', tmp, '-c:a', 'libvorbis', '-q:a', str(q), path], check=True)
    os.unlink(tmp)


if __name__ == '__main__':
    os.makedirs(os.path.join(ROOT, 'sfx'), exist_ok=True)
    os.makedirs(os.path.join(ROOT, 'ambient'), exist_ok=True)
    for name, (fn, gain) in SFX.items():
        x = fn()
        x = fade(norm(x, gain), .001, .02)
        write_ogg(os.path.join(ROOT, 'sfx', name + '.ogg'), x, SR, 5)
    for name, fn in (('rain', amb_rain), ('cafe', amb_cafe), ('brown', amb_brown)):
        x, sr = fn()
        write_ogg(os.path.join(ROOT, 'ambient', name + '.ogg'), x, sr, 3)
    print('sfx', len(SFX), 'ambient 3')
