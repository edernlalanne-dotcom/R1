#!/usr/bin/env python3
"""Soundtrack, sound effects and voice mix for The Gold Digger.
Reads src/beats.json and voices/*.wav, writes build/audio.wav and src/mouth.json."""
import json, os, sys, wave
import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
B = json.load(open(os.path.join(ROOT, 'src', 'beats.json')))
C = B['cues']
SR = 48000
DUR = B['duration']
N = SR * DUR
rng = np.random.default_rng(7)

def bus():
    return np.zeros((N, 2))

def place(buf, sig, t0, gain=1.0, pan=0.0):
    i = int(round(t0 * SR))
    if i >= N or i + len(sig) <= 0:
        return
    if i < 0:
        sig = sig[-i:]; i = 0
    sig = sig[:N - i]
    l = np.sqrt(0.5 * (1 - pan)); r = np.sqrt(0.5 * (1 + pan))
    buf[i:i + len(sig), 0] += sig * gain * l * 1.414
    buf[i:i + len(sig), 1] += sig * gain * r * 1.414

def tt(d):
    return np.arange(int(d * SR)) / SR

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

def filt(x, kind, f, order=2):
    sos = signal.butter(order, f, kind, fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=0)

def noise(d):
    return rng.standard_normal(int(d * SR))

def fade(x, a=0.005, r=0.02):
    n = len(x); e = np.ones(n)
    na = min(n, int(a * SR)); nr = min(n, int(r * SR))
    if na: e[:na] = np.linspace(0, 1, na)
    if nr: e[-nr:] *= np.linspace(1, 0, nr)
    return x * e

# ---------- instruments ----------
def bass(m, d=0.5):
    t = tt(d + 0.25); f = hz(m)
    x = np.sin(2*np.pi*f*t) + 0.45*np.sin(4*np.pi*f*t) * np.exp(-t*6) + 0.2*np.sin(6*np.pi*f*t)*np.exp(-t*10)
    x += 0.25 * filt(noise(d + 0.25), 'low', 900) * np.exp(-t*60)
    return fade(x * np.exp(-t * 3.2 / max(d, .2)), 0.004, 0.08)

def rhodes(m, d=0.6):
    t = tt(d + 0.5); f = hz(m)
    mod = np.sin(2*np.pi*f*14*t) * np.exp(-t*18) * 0.6 + np.sin(2*np.pi*f*t) * 1.2 * np.exp(-t*2.5)
    x = np.sin(2*np.pi*f*t + mod) * np.exp(-t*2.2)
    x *= 1 + 0.15*np.sin(2*np.pi*5.2*t)
    return fade(x, 0.003, 0.2)

def vibe(m, d=0.8):
    t = tt(d + 1.2); f = hz(m)
    x = np.sin(2*np.pi*f*t) + 0.35*np.sin(2*np.pi*f*4*t)*np.exp(-t*9) + 0.1*np.sin(2*np.pi*f*10*t)*np.exp(-t*25)
    x *= np.exp(-t*2.0) * (1 + 0.25*np.sin(2*np.pi*5.5*t))
    return fade(x, 0.002, 0.3)

def pizz(m, d=0.25):
    t = tt(0.45); f = hz(m)
    x = sum(np.sin(2*np.pi*f*k*t) / k * np.exp(-t*(9 + 3*k)) for k in range(1, 7))
    return fade(x, 0.002, 0.05)

def piano(m, d=1.2):
    t = tt(d + 1.5); f = hz(m)
    x = sum(np.sin(2*np.pi*f*k*(1+0.0004*k*k)*t) / (k**1.3) * np.exp(-t*(1.2 + 0.7*k)) for k in range(1, 9))
    x += 0.3*filt(noise(d + 1.5), 'band', [f*2, f*6]) * np.exp(-t*80)
    return fade(x, 0.002, 0.4)

def strings(ms, d, bright=1800):
    t = tt(d); x = np.zeros(len(t))
    for m in ms:
        f = hz(m)
        for det in (-0.006, 0.0, 0.007):
            ph = 2*np.pi*f*(1+det)*t + rng.uniform(0, 6)
            x += signal.sawtooth(ph + 0.3*np.sin(2*np.pi*5*t))
    x = filt(x, 'low', bright, 2) / (3*len(ms))
    a = min(d*0.35, 1.2); r = min(d*0.3, 1.0)
    return fade(x, a, r)

def bell(m, d=1.5, bright=1.0):
    t = tt(d); f = hz(m)
    x = sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*dk) for r, a, dk in
            ((1, 1, 3), (2.76, .5*bright, 5), (5.4, .25*bright, 8), (8.9, .12*bright, 12)))
    return fade(x, 0.001, 0.2)

def hat(open_=False):
    d = 0.25 if open_ else 0.06
    x = filt(noise(d), 'high', 7000) * np.exp(-tt(d) * (14 if open_ else 70))
    return x

def brush(d=0.18):
    t = tt(d)
    return filt(noise(d), 'band', [2500, 9000]) * np.sin(np.pi*t/d)**2 * 0.6

def snap():
    t = tt(0.08)
    return filt(noise(0.08), 'band', [1800, 4200]) * np.exp(-t*90) * 2.0

def kick():
    t = tt(0.3)
    return np.sin(2*np.pi*(45*t + 40*(1-np.exp(-t*30))/30)) * np.exp(-t*12)

# ---------- sfx ----------
def whoosh(d=0.6, f0=300, f1=4000, peak=0.6):
    n = int(d*SR); x = rng.standard_normal(n); t = np.arange(n)/SR
    out = np.zeros(n); blk = 512
    for i in range(0, n, blk):
        u = i / n; fc = f0 * (f1/f0) ** (1 - abs(2*u - 1) if peak < 0 else u)
        sos = signal.butter(2, [fc*0.6, min(fc*1.6, SR*0.45)], 'band', fs=SR, output='sos')
        seg = x[max(0, i-2000):i+blk]
        out[i:i+blk] = signal.sosfilt(sos, seg)[-min(blk, n-i):][:n-i]
    env = np.where(t < d*peak, (t/(d*peak))**2, ((d-t)/(d*(1-peak)))**1.5)
    return out * env

def tick(f=2400):
    t = tt(0.025)
    return np.sin(2*np.pi*f*t) * np.exp(-t*220)

def beep(f=1200, d=0.09):
    t = tt(d)
    return fade(np.sin(2*np.pi*f*t) + 0.3*np.sin(4*np.pi*f*t), 0.003, 0.02)

def clink(f=3100):
    t = tt(0.6)
    return sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*dk)*a for r, a, dk in ((1, 1, 9), (1.47, .6, 12), (2.09, .4, 16), (2.56, .3, 22)))

def step(heel=True):
    t = tt(0.09)
    x = filt(noise(0.09), 'band', [1500, 5000] if heel else [300, 1500]) * np.exp(-t*110)
    x += 0.6*np.sin(2*np.pi*140*t)*np.exp(-t*60)
    return x

def key_click():
    t = tt(0.03)
    return filt(noise(0.03), 'band', [2500, 6500]) * np.exp(-t*160) + 0.4*np.sin(2*np.pi*1900*t)*np.exp(-t*200)

def pour(d):
    t = tt(d)
    x = filt(noise(d), 'band', [900, 5000])
    x *= 0.5 + 0.5*np.abs(np.sin(2*np.pi*11*t + 3*np.sin(2*np.pi*2.3*t)))
    bub = np.zeros(len(t))
    for _ in range(int(d*25)):
        i = rng.integers(0, len(t)-2000); f = rng.uniform(500, 1500); tb = tt(0.04)
        bub[i:i+len(tb)] += np.sin(2*np.pi*f*(1+6*tb)*tb)*np.exp(-tb*90)
    return fade((x*0.5 + bub*0.8), 0.15, 0.4)

def kaching():
    x = np.zeros(int(1.6*SR))
    for i, (dt, f) in enumerate(((0, 2200), (0.07, 3300))):
        b = bell(69, 1.2) * 0; t = tt(1.2)
        b = sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*6)*a for r, a in ((1, 1), (1.5, .5), (2.4, .3)))
        j = int(dt*SR); x[j:j+len(b)] += b
    sh = filt(noise(0.5), 'high', 5000) * np.abs(np.sin(2*np.pi*23*tt(0.5))) * np.exp(-tt(0.5)*7)
    x[int(.02*SR):int(.02*SR)+len(sh)] += sh*1.2
    return x

def sparkle(d=1.0):
    x = np.zeros(int((d+1)*SR))
    for i in range(10):
        b = bell(84 + [0, 4, 7, 12, 16, 19, 24][i % 7], 0.9, 0.5)
        j = int(i * d/12 * SR); x[j:j+len(b)] += b * (0.5 + 0.05*i)
    return x

def boom():
    t = tt(3.0)
    x = np.sin(2*np.pi*(34*t + 50*(1-np.exp(-t*7))/7)) * np.exp(-t*1.6)
    x += 0.4*filt(noise(3.0), 'low', 300) * np.exp(-t*5)
    return x

def rev_cym(d=2.0):
    t = tt(d)
    return filt(noise(d), 'high', 4500) * (t/d)**3

def reverb(x, d=1.6, wet=0.25, seed=3):
    r = np.random.default_rng(seed)
    n = int(d*SR); t = np.arange(n)/SR
    out = x.copy()
    for ch in range(2):
        ir = r.standard_normal(n) * np.exp(-t * 6.9/d)
        ir = filt(ir, 'low', 6000); ir[:int(0.012*SR)] = 0
        ir /= np.sqrt(np.sum(ir**2))
        out[:, ch] = x[:, ch] + wet * signal.fftconvolve(x[:, ch], ir)[:len(x)]
    return out

# ================= MUSIC =================
music = bus()
BPM = 104.0; BEAT = 60/BPM; BAR = 4*BEAT
SW = 0.64
BASS = [[38, 41, 45, 48], [50, 48, 45, 41], [43, 46, 50, 49], [45, 49, 52, 51]]
CH = [[53, 57, 60, 64], [53, 57, 60, 64], [53, 58, 62, 69], [55, 61, 65, 68]]
MEL = [[(0, 69, .5), (1, 72, .5), (1+SW, 74, 1), (3, 72, .4), (3+SW, 69, 1.2)],
       [(2, 65, .5), (2+SW, 67, .4), (3, 69, 1)],
       [(0, 70, 1), (1+SW, 74, .4), (2, 77, 1.4)],
       [(0, 76, .5), (SW, 73, .4), (1, 69, 1), (2+SW, 68, .3), (3, 69, 1)]]

def groove(t0, t1, lvl):
    """lvl(t) -> dict of layer gains: bass, hat, snap, keys, mel, kick"""
    nb = int(np.ceil((t1 - t0)/BAR))
    for b in range(nb):
        bt = t0 + b*BAR; k = b % 4
        for q in range(4):
            t = bt + q*BEAT
            if t >= t1 - 0.05: continue
            g = lvl(t)
            place(music, bass(BASS[k][q], BEAT*0.9), t, 0.50*g.get('bass', 1))
            if g.get('kick', 0) and q in (0, 2): place(music, kick(), t, 0.35*g['kick'])
            place(music, brush(), t, 0.10*g.get('hat', 1), 0.2)
            place(music, hat(), t + SW*BEAT, 0.07*g.get('hat', 1), 0.25)
            if q in (1, 3): place(music, snap(), t, 0.16*g.get('snap', 1), -0.2)
        for (q, dd) in ((1+SW, 0.25), (3, 0.5)) if k % 2 == 0 else ((SW, 0.3), (2+SW, 0.4)):
            t = bt + q*BEAT
            if t >= t1 - 0.05: continue
            g = lvl(t).get('keys', 1)
            for i, m in enumerate(CH[k]):
                place(music, rhodes(m, dd), t + i*0.006, 0.075*g, -0.3 + 0.2*i)
        for (q, m, dd) in MEL[k]:
            t = bt + q*BEAT
            if t >= t1 - 0.05: continue
            g = lvl(t)
            place(music, vibe(m + g.get('oct', 0), dd*BEAT), t, 0.16*g.get('mel', 1), 0.3)

T_IN = C['interior']; STOP = C['musicStop']
def lvlA(t):
    if t < 12:   return dict(bass=1, hat=1, snap=1, keys=1, mel=1)
    if t < 24:   return dict(bass=1, hat=.8, snap=1, keys=.25, mel=0)
    if t < 37:   return dict(bass=1, hat=1, snap=.8, keys=1, mel=.9, oct=-12 if t < 30.5 else 0)
    return dict(bass=.9, hat=.8, snap=.6, keys=.9, mel=.5)
groove(T_IN, STOP, lvlA)
# scene 2 suspense: tick-tock pizzicato
for i, t in enumerate(np.arange(12.0 + (T_IN - 12.0) % BEAT, 21.0, BEAT/2)):
    place(music, pizz(62 if i % 2 == 0 else 57), t, 0.10, -0.4 if i % 2 else 0.4)
# scene 3 lush pad
for b in range(int((37-24)/BAR) + 1):
    t = T_IN + np.ceil((24 - T_IN)/BAR)*BAR + b*BAR
    if t < 36: place(music, strings([m + 12 for m in CH[b % 4][:3]], BAR*1.05, 1400), t, 0.10)

# intro: skyline swell + harp gliss
place(music, strings([38, 50, 57, 62, 65, 69], 5.2, 2200), 0.0, 0.22)
sc = [50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86]
for i, m in enumerate(sc):
    place(music, piano(m, 0.5), 2.9 + i*0.095, 0.10 + 0.006*i, -0.6 + 1.2*i/len(sc))
place(music, bell(86, 2.0, .6), 4.45, 0.12)

# tape-stop on the record at musicStop
i0 = int((STOP - 0.02) * SR)
seg_len = int(0.42 * SR)
src = music[i0:i0 + seg_len * 2].copy()
music[i0:] = 0
u = np.arange(seg_len) / seg_len
pos = np.cumsum((1 - u) ** 1.6); pos = pos / pos[-1] * seg_len * 0.55
for ch in range(2):
    music[i0:i0+seg_len, ch] = np.interp(pos, np.arange(len(src)), src[:, ch]) * (1 - u) ** 0.6
musicA = music; music = bus()

# B: 50-62 sneaky pizzicato build, hit at billion
BB = 60/100.0
pat = [38, 41, 45, 44, 38, 41, 45, 48]
t = 50.3; i = 0
while t < C['combine'] - 0.05:
    g = 0.14 + 0.012 * i * (1 if t > 54 else 0.3)
    place(music, pizz(pat[i % 8] + 12), t, g, -0.2)
    place(music, bass(pat[i % 8], BB*0.5), t, 0.30)
    if i % 2 == 1: place(music, tick(900), t, 0.10, 0.4)
    if t > 56.5: place(music, pizz(pat[i % 8] + 24), t + BB/2, g*0.7, 0.3)
    t += BB; i += 1
place(music, strings([50, 57, 62], C['combine'] - 57.5, 2600) * np.linspace(0.2, 1, int((C['combine'] - 57.5)*SR))**1.5, 57.5, 0.16)
for k, cue in enumerate(('icon1', 'icon2', 'icon3')):
    for j, m in enumerate(([74, 77], [77, 81], [81, 86])[k]):
        place(music, bell(m, 1.8, .8), C[cue] + j*0.09, 0.2, -0.4 + 0.4*k)
place(music, whoosh(0.75, 400, 6000, 0.9), C['combine'], 0.35)
hit = C['billion']
for m in (38, 50, 57, 62, 66, 69, 74, 78):
    place(music, strings([m], 2.0, 3500), hit, 0.085)
    place(music, piano(m, 1.5), hit, 0.10)
place(music, kick(), hit, 0.7)
place(music, bell(86, 2.5), hit, 0.10); place(music, bell(90, 2.5), hit + 0.1, 0.08)

# C: 65.8-77 playful return
T_C = C['orbit1'] + 0.15
def lvlC(t):
    if t < 69.8: return dict(bass=1, hat=1, snap=1, keys=.9, mel=.7)
    if t < 73.2: return dict(bass=.9, hat=.5, snap=1, keys=0, mel=0)
    return dict(bass=0, hat=0, snap=0, keys=0, mel=0)
groove(T_C, 73.2, lvlC)
# wah-wah-waaah after the punchline
def wah(m, d):
    t = tt(d); f = hz(m) * (1 - 0.03*t/d)
    x = signal.sawtooth(2*np.pi*np.cumsum(f)/SR)
    out = np.zeros(len(t)); blk = 256
    for i in range(0, len(t), blk):
        u = i/len(t); fc = 500 + 900*np.sin(np.pi*min(1, u*1.6))**2
        sos = signal.butter(2, [fc*0.7, fc*1.4], 'band', fs=SR, output='sos')
        seg = x[max(0, i-1500):i+blk]
        out[i:i+blk] = signal.sosfilt(sos, seg)[-min(blk, len(t)-i):]
    return fade(out, 0.02, 0.08)
for (dt, m, d) in ((0, 58, .42), (.5, 57, .42), (1.0, 56, .42), (1.5, 55, 1.2)):
    place(music, wah(m, d), C['wah'] + dt, 0.42, -0.1)
    place(music, bass(m - 24, d), C['wah'] + dt, 0.3)

# D: 77.5-90 hopeful piano + strings, sting at titleHit
BD = 60/72.0
prog = [(77.6, [50, 57, 62, 66, 69]), (79.27, [47, 54, 59, 62, 66]), (80.93, [43, 50, 55, 59, 62]),
        (82.6, [45, 52, 57, 61, 64]), (84.27, [43, 50, 55, 59, 62, 67]), (85.93, [45, 52, 57, 61, 64, 69])]
for n, (t0, ch) in enumerate(prog):
    g = 0.12 + 0.02*n
    place(music, piano(ch[0] - 12, 1.6), t0, g*1.1)
    arp = [ch[1], ch[2], ch[3], ch[4], ch[3], ch[2], ch[3], ch[4]]
    for j, m in enumerate(arp):
        tj = t0 + j * BD/4 * (1.0)
        if tj < t0 + BD*2 - 0.02: place(music, piano(m + 12, 0.5), tj, g*0.75, -0.3 + 0.08*j)
    place(music, strings([m + 12 for m in ch[1:4]], BD*2 + 0.5, 1500 + 350*n), t0 - 0.1, 0.06 + 0.022*n)
TH = C['titleHit']
place(music, rev_cym(2.2), TH - 2.2, 0.20)
place(music, whoosh(1.2, 200, 3000, 0.95), TH - 1.2, 0.25)
place(music, boom(), TH, 0.6)
end_d = DUR - TH - 0.05
for m in (26, 38, 50, 57, 62, 66, 69, 74, 78, 81):
    place(music, strings([m], end_d, 3200), TH, 0.075)
    place(music, piano(m, end_d), TH + 0.01, 0.11)
for j, m in enumerate((86, 90, 93, 98)):
    place(music, bell(m, 2.2, .7), TH + 0.05 + 0.12*j, 0.09, -0.5 + 0.33*j)
place(music, bell(98, 1.6, .5), C['tagline'], 0.08)
musicB = reverb(music, 2.2, 0.30, 5)
music = reverb(musicA, 1.2, 0.16, 4) + musicB

# ================= AMBIENCE + SFX =================
sfx = bus()
# exterior wind
w = filt(noise(6), 'low', 500) * (0.6 + 0.4*np.sin(2*np.pi*0.3*tt(6)))
place(sfx, fade(w, 0.5, 1.2) , 0, 0.5)
place(sfx, whoosh(4.4, 150, 2500, 0.97), 0.15, 0.30)
w2 = filt(noise(7), 'low', 450) * np.linspace(0, 1, 7*SR)**1.5
place(sfx, fade(w2, 0.3, 0.3), C['pull'] + 0.8, 0.30)
place(sfx, whoosh(2.2, 200, 1800, 0.5), C['pull'] + 0.4, 0.3)

# crowd murmur
def murmur(d, seed):
    r = np.random.default_rng(seed); x = np.zeros(int(d*SR)); t = np.arange(len(x))/SR
    for v in range(14):
        f0 = r.uniform(110, 240)
        src = signal.sawtooth(2*np.pi*f0*t + 4*np.sin(2*np.pi*r.uniform(.2, .6)*t + r.uniform(0, 6)))
        fc = r.uniform(400, 1500)
        src = signal.sosfilt(signal.butter(2, [fc*0.7, fc*1.4], 'band', fs=SR, output='sos'), src)
        syl = np.clip(np.sin(2*np.pi*r.uniform(3, 5.5)*t + r.uniform(0, 6)) * np.sin(2*np.pi*r.uniform(.15, .5)*t + r.uniform(0, 6)), 0, 1)
        x += src * syl
    return filt(x, 'low', 2500) / 14
mur = np.stack([murmur(DUR, 11), murmur(DUR, 12)], 1)
tA = np.arange(N)/SR
menv = np.interp(tA, [0, 4.3, 4.6, 11.8, 12.2, STOP - .05, STOP + .15, 49.8, 51, 76.8, 78.4, C['pull'], C['pull'] + 1.6, DUR],
                 [0, 0, 1, 1, .8, .8, .12, .12, .6, .6, .22, .22, 0, 0])
amb = reverb(mur * menv[:, None] * 0.9, 1.4, 0.35, 9)
r2 = np.random.default_rng(21)
for _ in range(26):
    t = r2.uniform(5, 76)
    if STOP - 1 < t < 51: continue
    place(sfx, clink(r2.uniform(2600, 4200)), t, 0.035, r2.uniform(-.8, .8))

# footsteps
def steps(t0, t1, every, gain, pan0=0, pan1=0, g1=None):
    n = int((t1 - t0)/every)
    for i in range(n + 1):
        u = i/max(1, n)
        place(sfx, step(), t0 + i*every, (gain if g1 is None else gain + (g1 - gain)*u), pan0 + (pan1 - pan0)*u)
steps(C['walkIn0'] + .2, C['walkIn1'], 0.52, 0.16, -.5, .1)
steps(C['approach0'] + .1, C['approach1'], 0.6, 0.16)
steps(C['lenaIn0'] + .1, C['lenaIn1'], 0.5, 0.10, -.5, 0, 0.2)
steps(C['lenaOut0'], C['lenaOut1'] - .3, 0.5, 0.2, 0, -.6, 0.04)

# counters
def counter(t0, d, f0, gain):
    n = int(d * 28)
    for i in range(n):
        place(sfx, tick(f0 * (1 + 0.5*i/n)), t0 + i*d/n, gain, 0.1)
counter(C['count1'], 0.7, 1500, 0.10); place(sfx, beep(700, 0.16), C['count1'] + 0.75, 0.10)
counter(C['count2'], 0.8, 1900, 0.11); place(sfx, bell(79, .8, .5), C['count2'] + 0.85, 0.16)
counter(C['count3'], 1.0, 2300, 0.12)
for j, m in enumerate((74, 78, 81, 86)):
    place(sfx, bell(m, 1.2, .8), C['count3'] + 1.05 + j*0.06, 0.16)
place(sfx, kaching(), C['count3'] + 1.05, 0.10)
for j in range(3): place(sfx, beep(1500, 0.05), C['lock'] - 0.36 + j*0.12, 0.14)
place(sfx, beep(2000, 0.3), C['lock'], 0.16); place(sfx, beep(1000, 0.3), C['lock'], 0.08)
place(sfx, whoosh(0.4, 500, 5000, .5), C['whip1'], 0.3, -.3)
place(sfx, whoosh(0.4, 500, 5000, .5), C['whip2'], 0.3, .3)
# scene 3 fizz
fz = filt(noise(6.5), 'high', 6000) * (0.5 + 0.5*rng.random(int(6.5*SR))**8)
place(sfx, fade(fz, 1, 1.5), 24, 0.035, -0.6)
# watch tick macro
for i in range(7): place(sfx, tick(4200), 37.1 + i*0.5, 0.05)
# snap zoom + awkward silence
place(sfx, whoosh(0.3, 800, 6000, .7), C['snap'] - 0.05, 0.4)
place(sfx, pour(C['pour1'] - C['pour0']), C['pour0'], 0.22, 0.2)
for i in range(4): place(sfx, tick(1200 - 120*i), C['pour1'] + 0.02 + i*0.0, 0.0)
# billion
place(sfx, kaching(), C['billion'], 0.26)
place(sfx, sparkle(0.8), C['billion'] + 0.1, 0.10)
# orbit + relock
place(sfx, whoosh(1.3, 250, 5000, .6), C['orbit0'] - 0.05, 0.5)
for j in range(2): place(sfx, beep(1500, 0.05), C['relock'] - 0.24 + j*0.12, 0.14)
place(sfx, beep(2000, 0.28), C['relock'], 0.16)
# dim
place(sfx, np.sin(2*np.pi*(90 - 30*tt(1.4))*tt(1.4)) * np.exp(-tt(1.4)*2.5), C['dim'], 0.25)
# typing
txt = "How to start my own business?"
for i in range(len(txt)):
    place(sfx, key_click(), C['type0'] + i*(C['type1'] - C['type0'])/len(txt), 0.16 if txt[i] != ' ' else 0.2, 0.1)
place(sfx, sparkle(0.7), C['sparkle'], 0.16)
place(sfx, sparkle(1.6), C['particles'] + 0.5, 0.07)
sfx = reverb(sfx, 1.0, 0.18, 6) + amb

# ================= VOICES =================
def load(name):
    w = wave.open(os.path.join(ROOT, 'voices', name + '.wav'))
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(float) / 32768
    assert w.getframerate() == SR
    return x

def rms_norm(x, target):
    act = x[np.abs(x) > 0.02]
    r = np.sqrt(np.mean(act**2)) if len(act) else 1e-3
    return x * target / r

voice = bus(); dia = bus()
FPSM = 60
mouth = {k: np.zeros(DUR*FPSM + 1) for k in 'VAL'}
PAN = {'N': 0, 'V': -0.12, 'A': 0.12, 'L': 0.0}
spans = []
for ln in B['lines']:
    x = load(ln['id']); who = ln['who']
    x = filt(x, 'high', 70)
    x = rms_norm(x, 0.13 if who == 'N' else 0.11)
    if ln['id'] == 'v1': x *= 1.5
    spans.append((ln['t'], ln['t'] + len(x)/SR, ln['id']))
    place(voice if who == 'N' else dia, x, ln['t'], 1.0, PAN[who])
    if who in mouth:
        e = np.abs(signal.hilbert(filt(x, 'band', [150, 4000])))
        e = filt(e, 'low', 14)
        e = np.clip(e / (np.percentile(e, 96) + 1e-6), 0, 1)
        nfr = int(len(x)/SR*FPSM)
        vals = np.array([e[int(i*SR/FPSM):int((i+1)*SR/FPSM)].mean() for i in range(nfr)])
        vals = np.clip(vals*1.25, 0, 1)**0.75
        vals[vals < 0.08] = 0
        i0 = int(round(ln['t']*FPSM))
        mouth[who][i0:i0+nfr] = np.maximum(mouth[who][i0:i0+nfr], vals)
spans.sort()
for a, b in zip(spans, spans[1:]):
    assert a[1] <= b[0] + 0.01, ('overlap', a, b)
assert spans[-1][1] < DUR
dia = reverb(dia, 0.7, 0.10, 8)
voice = voice + dia
json.dump({'fps': FPSM, **{k: [round(float(v), 2) for v in mouth[k]] for k in mouth}},
          open(os.path.join(ROOT, 'src', 'mouth.json'), 'w'), separators=(',', ':'))

# duck music under voices
venv = np.abs(voice).max(axis=1)
venv = signal.sosfiltfilt(signal.butter(1, 3, 'low', fs=SR, output='sos'), np.maximum(venv, 0))
duck = 1 - 0.5*np.clip(venv/0.05, 0, 1)
mix = music * duck[:, None] * 0.8 + sfx * 0.9 + voice * 1.9
mix = filt(mix, 'high', 25)
# end fade so the film closes clean at exactly DUR
mix[-int(0.35*SR):] *= np.linspace(1, 0, int(0.35*SR))[:, None]**1.5
peak = np.abs(mix).max()
mix = np.tanh(mix / peak * 1.6) / np.tanh(1.6) * 0.89
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'build', 'audio.wav')
w = wave.open(out, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((mix * 32767).astype(np.int16).tobytes()); w.close()
print('wrote', out, 'peak', round(float(peak), 3), 'voice spans', [(round(a, 2), round(b, 2), i) for a, b, i in spans])
