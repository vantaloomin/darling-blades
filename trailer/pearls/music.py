"""Compose and mix the teaser's soundtrack: an original jig, all synthesized,
plus the game's own sound effects laid on the picture.

  python trailer/pearls/music.py      writes assets/soundtrack.wav

6/8 at 96 dotted quarters a minute: a bar is 1.25 s, 30 frames. Needs NumPy,
SciPy and FFmpeg.
"""
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
SFX = HERE.parents[1] / 'public' / 'assets' / 'audio' / 'sfx'
R = 48000
BAR, EIGHTH, FRAME = 1.25, 1.25 / 6, 1 / 24
BARS = 25
rng = np.random.default_rng(21)
N = int((BARS * BAR + 1.0) * R)
dry, wet, amb = np.zeros((N, 2)), np.zeros((N, 2)), np.zeros((N, 2))

START = {'fleet': 0, 'captains': 3, 'island': 8, 'plunder': 13, 'court': 17, 'title': 20}


def at(shot, frame=0):
    return START[shot] * BAR + frame * FRAME


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def ts(d):
    return np.arange(int(d * R)) / R


def env(t, a, r):
    d = t[-1] if len(t) else 0
    return np.clip(t / a, 0, 1) * np.clip((d - t) / r, 0, 1)


def put(when, x, gain=1.0, pan=0.0, send=0.25, bus=None):
    i = int(when * R)
    if i < 0:
        x, i = x[-i:], 0
    x = x[:N - i]
    st = x[:, None] * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.41 if x.ndim == 1 else x
    (dry if bus is None else bus)[i:i + len(st)] += st * gain
    if send:
        wet[i:i + len(st)] += st * gain * send


def filt(x, lo=None, hi=None, order=2):
    if lo and hi:
        s = signal.butter(order, [lo, hi], 'band', fs=R, output='sos')
    elif lo:
        s = signal.butter(order, lo, 'high', fs=R, output='sos')
    else:
        s = signal.butter(order, hi, 'low', fs=R, output='sos')
    return signal.sosfilt(s, x)


# --- instruments ------------------------------------------------------------

def pluck(m, d=0.9, bright=0.5, body=1.0):
    """A plucked string (Karplus-Strong)."""
    f = hz(m)
    p = R / f - 0.5
    k = int(p)
    n = int(d * R)
    ex = filt(rng.uniform(-1, 1, k + 1), hi=min(R / 2.2, 1500 + 9000 * bright))
    # The loop as one IIR filter: delay by p, average neighbours, lose a little.
    frac, g = p - k, 0.5 ** (1 / (f * (0.20 + 0.28 * body)))
    a = np.zeros(k + 3)
    a[0] = 1
    a[k], a[k + 1], a[k + 2] = -g * 0.5 * (1 - frac), -g * 0.5, -g * 0.5 * frac
    x = np.zeros(n)
    x[:len(ex)] = ex[:n]
    y = signal.lfilter([1], a, x)
    t = ts(d)[:n]
    y *= np.minimum(1, (d - t) / 0.05)
    return y / (np.abs(y).max() + 1e-9)


def reed(m, d, tremolo=5.5):
    """Concertina: two slightly detuned reeds."""
    t = ts(d)
    x = 0
    for det in (-3.5, 3.5):
        f = hz(m) * 2 ** (det / 1200)
        x = x + sum(np.sin(2 * np.pi * f * h * t + h) / h ** 1.05 * (1.25 if h % 2 else 0.7) for h in range(1, 13) if f * h < 9000)
    x = filt(x, hi=3600) * (1 + 0.06 * np.sin(2 * np.pi * tremolo * t))
    return x * env(t, 0.018, 0.05) / 3.2


def whistle(m, d, slide=0.0):
    t = ts(d)
    vib = 0.006 * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.13) / 0.12, 0, 1)
    f = hz(m) * 2 ** (slide * np.exp(-t / 0.018) / 12) * (1 + vib)
    ph = 2 * np.pi * np.cumsum(f) / R
    x = np.sin(ph) + 0.22 * np.sin(2 * ph) + 0.10 * np.sin(3 * ph) + 0.03 * np.sin(4 * ph)
    x += filt(rng.normal(size=len(t)), 1800, 6500) * 0.05 * (0.6 + 2.0 * np.exp(-t / 0.02))
    return x * env(t, 0.014, 0.045)


def fiddle(m, d):
    t = ts(d)
    vib = 0.005 * np.sin(2 * np.pi * 5.9 * t + 1) * np.clip((t - 0.10) / 0.12, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(m) * (1 + vib)) / R
    x = sum(np.sin(h * ph) / h * (1 if h < 7 else 0.6) for h in range(1, 18) if hz(m) * h < 11000)
    x = x + 1.2 * filt(x, 900, 1500) + 0.9 * filt(x, 2600, 3600)
    x = filt(x, hi=6000) + filt(rng.normal(size=len(t)), 2500, 8000) * 0.05 * np.exp(-t / 0.03)
    return x * env(t, 0.022, 0.05) / 2.6


def pad(notes, d, a=0.4, r=0.6, hi=1800):
    t = ts(d)
    L = np.zeros((len(t), 2))
    for m in notes:
        for c, det in ((0, -6), (1, 6), (0, 2), (1, -2)):
            f = hz(m) * 2 ** (det / 1200)
            L[:, c] += sum(np.sin(2 * np.pi * f * h * t + rng.uniform(0, 6)) / h ** 1.5 for h in range(1, 8))
    L = np.stack([filt(L[:, 0], hi=hi), filt(L[:, 1], hi=hi)], 1)
    return L * env(t, a, r)[:, None] / (len(notes) * 2)


def drum(f0=62, d=0.75, snap=0.35, drop=2.3):
    t = ts(d)
    ph = 2 * np.pi * f0 * (t + (drop - 1) * 0.028 * (1 - np.exp(-t / 0.028)))
    x = np.sin(ph) * np.exp(-t / (d * 0.26)) + 0.4 * np.sin(1.59 * ph) * np.exp(-t / 0.07)
    x += snap * filt(rng.normal(size=len(t)), 500, 3800) * np.exp(-t / 0.014)
    return x * env(t, 0.0012, 0.06)


def stick(d=0.09, lo=1700, hi=5200):
    t = ts(d)
    return filt(rng.normal(size=len(t)), lo, hi) * np.exp(-t / 0.013)


def shaker(d=0.10):
    t = ts(d)
    return filt(rng.normal(size=len(t)), 5200, 12500) * np.clip(t / 0.02, 0, 1) * np.exp(-t / 0.028)


def clap():
    t = ts(0.22)
    x = sum(np.where(t > o, np.exp(-(t - o) / (0.007 if o < 0.02 else 0.045)), 0) for o in (0, 0.009, 0.019, 0.028))
    return filt(rng.normal(size=len(t)), 850, 5200) * x


def bell(m, d=1.7, soft=1.0):
    t = ts(d)
    return sum(a * np.sin(2 * np.pi * hz(m) * p * t) * np.exp(-t * q / d) for a, p, q in ((1, 1, 4.5), (0.5, 2.003, 6), (0.28 * soft, 3.01, 9), (0.14 * soft, 5.42, 15))) * env(t, 0.002, 0.1)


def whoosh(d=0.6, lo=300, hi=5000, peak=0.6):
    t = ts(d)
    n = rng.normal(size=len(t))
    k = np.clip(np.where(t < d * peak, t / (d * peak), (d - t) / (d * (1 - peak))), 0, 1) ** 2
    a, b = filt(n, lo, lo * 3), filt(n, hi / 3, hi)
    return (a * (1 - k) + b * k) * k


def cymbal(d=2.4, rise=False):
    t = ts(d)
    x = filt(rng.normal(size=len(t)), 3800, 15000)
    return x * ((t / d) ** 2.6 if rise else np.exp(-t / (d * 0.22))) * env(t, 0.002, 0.03 if rise else 0.3)


def clang(m=86):
    """Two blades meeting."""
    t = ts(1.3)
    x = sum(a * np.sin(2 * np.pi * hz(m) * p * t + p) * np.exp(-t / q) for a, p, q in ((1, 1, 0.32), (0.8, 1.47, 0.25), (0.7, 2.09, 0.20), (0.5, 2.76, 0.14), (0.4, 3.61, 0.09)))
    return (x / 2.4 + filt(rng.normal(size=len(t)), 3000, 12000) * np.exp(-t / 0.01)) * env(t, 0.0008, 0.1)


def sample(name):
    raw = subprocess.check_output(['ffmpeg', '-nostdin', '-v', 'error', '-i', str(SFX / f'{name}.ogg'), '-ar', str(R), '-ac', '2', '-f', 'f32le', '-'])
    x = np.frombuffer(raw, '<f4').reshape(-1, 2).astype(float)
    p = np.abs(x).max()
    first = np.flatnonzero(np.abs(x).max(1) > 0.02 * p)[0]
    return x[max(0, first - 100):] / p


# --- the tune --------------------------------------------------------------------

CH = {'D': (50, 57, 62, 66), 'C': (48, 55, 60, 64), 'G': (43, 55, 59, 62), 'A': (45, 57, 61, 64), 'Bm': (47, 54, 59, 62), 'Em': (52, 55, 59, 64), 'Dsus': (50, 57, 62, 67)}
_ = None
A1 = [(81, 78, 74, 74, 76, 78), (81, _, 83, 81, _, 78), (79, 76, 72, 72, 76, 79), (83, 81, 79, 78, 79, 81), (85, _, 81, 79, 78, 76)]
B1 = [(86, _, 81, 78, 79, 81), (83, 84, 83, 79, _, 76), (81, 79, 78, 76, 78, 79)]


def melody(bar, notes, voice, gain, pan=0.0, up=0, send=0.3):
    i = 0
    while i < 6:
        if notes[i] is not None:
            k = i + 1
            while k < 6 and notes[k] is None:
                k += 1
            d = (k - i) * EIGHTH
            t = bar * BAR + i * EIGHTH
            put(t, voice(notes[i] + up, d), gain * (1.12 if i % 3 == 0 else 0.92), pan, send)
        i += 1


def lead(bar, notes, g=1.0):
    melody(bar, notes, lambda m, d: fiddle(m, d * 0.95), 0.15 * g, -0.22)
    melody(bar, notes, lambda m, d: whistle(m, d * 0.92, -0.8), 0.11 * g, 0.24, 12)
    melody(bar, notes, lambda m, d: pluck(m, min(0.9, d + 0.35), 0.75), 0.17 * g, 0.38, 0, 0.18)


def backing(bar, chord, g=1.0, drums=True, squeeze=True):
    c = CH[chord]
    t = bar * BAR
    for b, root in ((0, c[0] - 12), (3, c[1] - 12)):
        put(t + b * EIGHTH, pluck(root, 0.62, 0.25, 1.4), 0.28 * g, 0, 0.05)
    if squeeze:
        for b, d, v in ((0, 1.6, 1.0), (2, 0.8, 0.6), (3, 1.6, 0.9), (5, 0.8, 0.65)):
            for m in c[1:]:
                put(t + b * EIGHTH, reed(m + 12, d * EIGHTH), 0.040 * v * g, -0.35 + 0.02 * (m % 5), 0.18)
    if drums:
        put(t, drum(58), 0.36 * g, 0, 0.12)
        put(t + 3 * EIGHTH, drum(72, 0.5, 0.5), 0.25 * g, 0.05, 0.12)
        for b in (2, 5):
            put(t + b * EIGHTH, drum(118, 0.22, 0.7, 1.4), 0.13 * g, -0.12, 0.10)
        for b in range(6):
            put(t + b * EIGHTH, shaker(), (0.075 if b % 3 else 0.12) * g, 0.42, 0.05)
        put(t + 3 * EIGHTH, clap(), 0.12 * g, -0.1, 0.25)


def hit(t, chord='D', g=1.0, tail=1.6):
    put(t, drum(46, 1.2, 0.5, 2.8), 0.62 * g, 0, 0.3)
    put(t, cymbal(), 0.11 * g, 0.2, 0.25)
    for m in CH[chord]:
        put(t, pluck(m, tail, 0.6, 1.8), 0.12 * g, -0.2, 0.3)
        put(t, reed(m + 12, min(tail, 0.7)), 0.045 * g, 0.2, 0.3)


# Fleet: drums and a drone, then the tune's pickup
hit(0, 'D', 0.9)
put(0, pad((38, 50, 57, 62), 3 * BAR, 0.05, 0.4, 1200), 0.17, send=0.3)
for bar, g in ((0, 0.75), (1, 0.9), (2, 1.0)):
    backing(bar, 'D' if bar < 2 else 'A', g, squeeze=bar > 0)
melody(1, (62, _, 69, 66, _, 62), lambda m, d: fiddle(m, d), 0.13, -0.15)
lead(2, (69, 71, 73, 74, 76, 79), 0.85)
put(2 * BAR + 0.35, cymbal(0.9, True), 0.10, 0, 0.2)

# Captains: one bar of tune each
for i, ch in enumerate(('D', 'D', 'C', 'G', 'A')):
    b = START['captains'] + i
    if i == 0:
        hit(b * BAR, 'D', 0.8)
    lead(b, A1[i])
    backing(b, ch)
    put(b * BAR - 0.24, whoosh(0.42, 400, 7000, 0.58), 0.16, (-1) ** i * 0.5, 0.15)

# Island: sunny and small, a held breath, then the whale
b = START['island']
for i, (ch, tune) in enumerate((('D', (74, _, 78, 81, _, 78)), ('G', (79, _, 83, 81, _, _)))):
    for k, m in enumerate((0, 1, 2, 3, 2, 1)):
        put((b + i) * BAR + k * EIGHTH, pluck(CH[ch][m] + 12, 0.8, 0.45), 0.13, -0.3, 0.25)
        put((b + i) * BAR + k * EIGHTH, shaker(), 0.05, 0.4, 0.05)
    melody(b + i, tune, lambda m, d: whistle(m, d * 0.9, -1.0), 0.115, 0.2, 0, 0.45)
    put((b + i) * BAR, pluck(CH[ch][0] - 12, 0.8, 0.2, 1.4), 0.30, 0, 0.05)
t = ts(1.9)
rumble = filt(rng.normal(size=len(t)), 28, 130) * (t / 1.9) ** 1.5 * env(t, 0.1, 0.12)
put(at('island', 46), rumble, 1.1, 0, 0.1)
glide = 2 * np.pi * np.cumsum(82 * 2 ** (np.interp(t, (0, 0.5, 1.3, 1.9), (0, 7, 12, 5)) / 12)) / R
call = (np.sin(glide) + 0.45 * np.sin(2 * glide) + 0.2 * np.sin(3 * glide)) * env(t, 0.35, 0.5)
put(at('island', 58), call, 0.17, 0.1, 1.0)
put(at('island', 62), whoosh(1.5, 180, 3800, 0.8), 0.42, -0.1, 0.3)
put(at('island', 66), cymbal(1.0, True), 0.10, 0, 0.2)
hit((b + 3) * BAR, 'D', 1.1)
wash = whoosh(2.2, 220, 4200, 0.06)
put((b + 3) * BAR - 0.08, wash, 0.36, 0.1, 0.3)
lead(b + 3, A1[0])
backing(b + 3, 'D')
lead(b + 4, (83, 81, 79, 78, 79, 81))
backing(b + 4, 'G')
for f, m in ((103, 86), (105, 90)):
    put(at('island', f), bell(m, 1.0, 0.4), 0.14, -0.2, 0.4)
put(at('island', 104), whoosh(1.5, 900, 9000, 0.12), 0.24, 0.25, 0.3)

# Plunder: blade, coins, five Pearls
b = START['plunder']
put(b * BAR, pad((45, 57, 61, 64), 0.72, 0.02, 0.05, 1500), 0.14)
for k in range(4):
    put(b * BAR + k * EIGHTH * 0.9, drum(88 + 9 * k, 0.24, 0.7, 1.4), 0.17 + 0.05 * k, 0, 0.12)
put(at('plunder', 10) - 0.05, whoosh(0.42, 600, 9000, 0.85), 0.34, 0.55, 0.1)
put(at('plunder', 18), clang(83), 0.20, 0.4, 0.35)
put(at('plunder', 18), sample('hit'), 0.42, 0, 0.1)
hit(at('plunder', 18), 'D', 0.8)
for i in range(16):
    put(at('plunder', 22 + i * 1.9 + rng.uniform(0, 1.2)), bell(rng.choice((98, 100, 102, 105, 107)), 0.34, 1.6), 0.035, rng.uniform(-0.7, 0.7), 0.15)
put(at('plunder', 22), sample('coin'), 0.24, 0, 0.1)
for i, m in enumerate((78, 81, 83, 86, 90)):
    f = 26 + i * 7
    put(at('plunder', f), bell(m, 1.5), 0.17, (i - 2) * 0.3, 0.55)
    put(at('plunder', f), bell(m + 12, 0.9), 0.06, (i - 2) * 0.3, 0.55)
for i, ch in enumerate(('G', 'A', 'D')):
    backing(b + 1 + i, ch, 0.95)
    lead(b + 1 + i, B1[i] if i else (83, _, 79, 81, _, 83), 0.9 if i else 0.55)
put(at('plunder', 70), sample('shimmer'), 0.20, 0, 0.3)

# Court: under water, a zither and slow light
b = START['court']
put(b * BAR - 0.35, whoosh(0.9, 200, 2600, 0.4), 0.30, 0, 0.4)
put(b * BAR, drum(44, 1.6, 0.1, 2.0), 0.55, 0, 0.5)
put(b * BAR, pad((47, 54, 59, 66), 1.5 * BAR, 0.10, 0.5, 1500), 0.28, send=0.7)
put((b + 1.4) * BAR, pad((43, 55, 62, 71), 1.75 * BAR, 0.35, 0.3, 1900), 0.28, send=0.7)
for k, m in enumerate((71, 74, 76, 78, 81, 83, 86, _, 83, 81, _, 78, 81, _, 86, 88, 90, 93)):
    if m:
        put((b + 0.02) * BAR + k * EIGHTH, pluck(m, 1.6, 0.85, 2.4), 0.16, 0.5 * np.sin(k), 0.75)
put(at('court', 2), sample('flip'), 0.22, 0, 0.4)
put(at('court', 24), bell(66, 2.4, 0.5), 0.16, 0, 0.9)
put(at('court', 56), cymbal(1.35, True), 0.13, 0, 0.3)

# Title: shell, two blades, the name, home
b = START['title']
hit(b * BAR, 'G', 0.75, 1.2)
backing(b, 'G', 0.85)
lead(b, (83, _, 81, 79, 81, 83), 0.85)
backing(b + 1, 'A', 1.0)
lead(b + 1, (85, _, 81, 85, 86, 88), 1.0)
put(at('title', 9), bell(86, 1.6), 0.16, 0, 0.6)
for f, p, m in ((32, 0.45, 86), (39, -0.45, 89)):
    put(at('title', f) - 0.25, whoosh(0.32, 700, 9000, 0.85), 0.22, p, 0.1)
    put(at('title', f), clang(m), 0.19, p, 0.4)
put(at('title', 45), cymbal(0.62, True), 0.12, 0, 0.2)
hit((b + 2) * BAR, 'D', 1.15, 2.0)
backing(b + 2, 'D', 0.95)
lead(b + 2, (90, _, _, 86, _, 81), 1.0)
backing(b + 3, 'C', 0.95)
lead(b + 3, (79, 81, 84, 83, 79, 76), 1.0)
end = (b + 4) * BAR
hit(end, 'D', 1.25, 2.2)
melody(b + 4, (86, _, _, _, _, _), lambda m, d: fiddle(m, 0.55), 0.13, -0.2)
melody(b + 4, (86, _, _, _, _, _), lambda m, d: whistle(m, 0.55, -1), 0.09, 0.2, 12)
put(end, pad((38, 50, 57, 62, 66), 1.7, 0.01, 1.3, 1800), 0.16, send=0.4)
put(end, sample('shimmer'), 0.16, 0, 0.3)

# The sea, louder on the open shots and muffled below
for shot, to, level, lo, hi in (('fleet', 'island', 0.055, 250, 4200), ('island', 'plunder', 0.075, 250, 4800), ('plunder', 'court', 0.040, 250, 3600), ('court', 'title', 0.085, 60, 420), ('title', None, 0.060, 60, 420)):
    d = (START[to] if to else BARS) * BAR - START[shot] * BAR
    t = ts(d)
    for c, ph in ((0, 0), (1, 1.4)):
        x = filt(rng.normal(size=len(t)), lo, hi) * (0.55 + 0.45 * np.sin(2 * np.pi * t / 2.9 + ph)) * env(t, 0.06, 0.06)
        i = int(START[shot] * BAR * R)
        amb[i:i + len(x), c] += x * level

# One hall for everyone
t = ts(1.7)
ir = np.stack([filt(rng.normal(size=len(t)), 260, 6500) * np.exp(-t / 0.36) for _c in (0, 1)], 1)
ir[:int(0.012 * R)] = 0
ir /= np.sqrt((ir ** 2).sum(0))
rev = np.stack([signal.fftconvolve(wet[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
mix = dry + rev * 0.85 + amb
mix = np.stack([filt(mix[:, c], lo=28) for c in (0, 1)], 1)
mix = np.tanh(mix / np.percentile(np.abs(mix), 99.7) * 0.75)
n = int(BARS * BAR * R)
mix = mix[:n]
fade = int(0.45 * R)
mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5
mix *= 0.89 / np.abs(mix).max()
wavfile.write(HERE / 'assets' / 'soundtrack.wav', R, (mix * 32767).astype(np.int16))
print(f'{n / R:.2f} s, rms {20 * np.log10(np.sqrt((mix ** 2).mean())):.1f} dBFS')
