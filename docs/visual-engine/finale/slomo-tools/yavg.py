#!/usr/bin/env python3
"""yavg.py VIDEO START DUR -> list of (t, mean luma) per frame; prints steps and maxima"""
import subprocess, re, sys, tempfile, os
v, s, d = sys.argv[1], float(sys.argv[2]), float(sys.argv[3])
f = tempfile.mktemp(suffix='.txt', dir='/tmp/lppm-slomo/work')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(s), '-t', str(d), '-i', v, '-vf', f'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file={f}', '-f', 'null', '-'], check=True)
y = [float(m) for m in re.findall(r'YAVG=([\d.]+)', open(f).read())]
step = int(sys.argv[4]) if len(sys.argv) > 4 else 10
for i in range(0, len(y), step): print(f'{s + i / 50:.2f} {y[i]:.3f}')
drops = sorted(range(1, len(y)), key=lambda i: y[i] - y[i - 1])[:3]
print('largest one-frame drops:', [(round(s + i / 50, 2), round(y[i] - y[i - 1], 3)) for i in drops])
