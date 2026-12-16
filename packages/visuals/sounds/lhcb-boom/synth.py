"""The LHCb boom and the riser before it, synthesised (no licence to clear). A port of outreach_talks
talks/2026_12_21_LPPM/scripts/lhcb_boom.py at 8917644 (17 Dec 2026, the 12 s boom), unchanged in its numbers: one
generator (numpy's default_rng, seed 21) draws the boom's noise first and then the riser's, so either file is made
by drawing both, and the two come out bit for bit as the talk's audio/lhcb_boom.wav and audio/lhcb_riser.wav.

  boom: 12 s, 48 kHz mono, 16-bit, true peak -1 dBFS. A sine gliding 85 -> 31 Hz (3 ms raised-cosine attack, a
    body decaying over about 0.8 s and 3.4 s), half of it through tanh saturation; an octave partial and a knock
    gliding 210 -> 90 Hz, both dying sooner; a 25 ms thud of noise low-passed at 1 kHz; a roll of noise below 140 Hz
    swelling in 0.12 s, decaying over 2.5 s, its loudness wandering; a 7 s dark room (noise low-passed at 500 Hz,
    tau 1.3 s, 30 % wet); high-passed at 25 Hz, low-passed at 2.5 kHz, the last 2.5 s faded with cos^2.
  riser: 3.2 s, true peak -3 dBFS: noise through a band-pass sweeping 70 -> 700 Hz (50 ms blocks) and a sine rising
    30 -> 62 Hz, swelling slowly then steeply, low-passed at 3 kHz, a 0.3 s fade in, cut (not faded) in its last 4 ms.

python -I synth.py boom|riser OUT.wav      (ffmpeg on PATH writes the WAV)
"""
import subprocess, sys, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly

SR = 48000
DUR = 12.0
RISE = 3.2
PEAK_DB = -1.0
RISER_PEAK_DB = -3.0
SEED = 21


def write(x, out, peak_db):
    tp = np.abs(resample_poly(x, 4, 1)).max()          # true peak, 4x oversampled
    x = x * 10 ** (peak_db / 20) / tp
    pcm = np.clip(np.round(x * 32767), -32768, 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(SR), '-i', '-', '-c:a', 'pcm_s16le', out],
                   input=pcm.tobytes(), check=True)


def boom(rng):
    n = int(DUR * SR); t = np.arange(n) / SR
    f = 31 + (85 - 31) * np.exp(-t / 0.11)
    ph = 2 * np.pi * np.cumsum(f) / SR
    att = np.clip(t / 0.003, 0, 1); att = 0.5 - 0.5 * np.cos(np.pi * att)
    env = att * (0.4 * np.exp(-t / 0.8) + 0.6 * np.exp(-t / 3.4))
    body = np.sin(ph) * env
    sat = np.tanh(5.0 * body) / np.tanh(5.0)
    octave = np.sin(2 * ph + 0.4) * att * np.exp(-t / 0.35) * 0.42
    fk = 90 + (210 - 90) * np.exp(-t / 0.07)
    knock = np.sin(2 * np.pi * np.cumsum(fk) / SR) * att * np.exp(-t / 0.2) * 0.62
    thud = sosfilt(butter(2, 1000, 'lowpass', fs=SR, output='sos'), rng.standard_normal(n)) * np.exp(-t / 0.025) * 0.75
    roll = sosfilt(butter(4, 140, 'lowpass', fs=SR, output='sos'), rng.standard_normal(n))
    wander = 0.7 + 0.3 * np.sin(2 * np.pi * 0.9 * t + 1.0) * np.sin(2 * np.pi * 0.37 * t)
    roll = roll / np.abs(roll).max() * (1 - np.exp(-t / 0.12)) * np.exp(-t / 2.5) * wander * 0.55
    dry = 0.5 * body + 0.5 * sat + octave + knock + thud + roll
    ir_t = np.arange(int(7.0 * SR)) / SR
    ir = sosfilt(butter(2, 500, 'lowpass', fs=SR, output='sos'), rng.standard_normal(len(ir_t))) * np.exp(-ir_t / 1.3)
    wet = fftconvolve(dry, ir)[:n]
    x = 0.7 * dry + 0.3 * wet / np.abs(wet).max() * np.abs(dry).max()
    x = sosfilt(butter(4, 25, 'highpass', fs=SR, output='sos'), x)
    x = sosfilt(butter(2, 2500, 'lowpass', fs=SR, output='sos'), x)
    fo = int(2.5 * SR); x[-fo:] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
    return x


def riser(rng):
    n = int(RISE * SR); t = np.arange(n) / SR; u = t / RISE
    amp = (np.exp(3.2 * u) - 1) / (np.exp(3.2) - 1)
    noise = rng.standard_normal(n); out = np.zeros(n); hop = 2400
    for a in range(0, n, hop):
        fc = 70 * (10 ** u[a])
        sos = butter(2, [fc * 0.7, fc * 1.4], 'bandpass', fs=SR, output='sos')
        b0, b1 = max(0, a - hop), min(n, a + hop)
        y = sosfilt(sos, noise[b0:b1])[a - b0:]
        out[a:a + len(y)] = y
    fs = 30 + 32 * u ** 1.5
    sub = np.sin(2 * np.pi * np.cumsum(fs) / SR) * 0.6
    x = (out / (np.abs(out).max() + 1e-9) + sub) * amp
    x = sosfilt(butter(2, 3000, 'lowpass', fs=SR, output='sos'), x)
    x[:int(0.3 * SR)] *= np.linspace(0, 1, int(0.3 * SR))
    x[-int(0.004 * SR):] *= np.linspace(1, 0, int(0.004 * SR))
    return x


def main(which, out):
    rng = np.random.default_rng(SEED)
    b = boom(rng)            # drawn first, always: the riser's noise comes after the boom's
    if which == 'boom':
        write(b, out, PEAK_DB)
    elif which == 'riser':
        write(riser(rng), out, RISER_PEAK_DB)
    else:
        sys.exit(f'boom or riser, not {which}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
