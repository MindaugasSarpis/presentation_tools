#!/usr/bin/env python3
"""match.py VIDEO REF.png START DUR -> per-frame SSIM of VIDEO's frames against one still; prints the best"""
import subprocess, re, sys, tempfile
v, ref, s, d = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
f = tempfile.mktemp(suffix='.log', dir='/tmp/lppm-slomo/work')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{s:.3f}', '-t', f'{d:.3f}', '-i', v, '-loop', '1', '-i', ref, '-lavfi', f'[0:v][1:v]ssim=stats_file={f}:shortest=1', '-f', 'null', '-'], check=True)
vals = [float(re.search(r'All:([\d.]+)', l).group(1)) for l in open(f)]
best = max(range(len(vals)), key=vals.__getitem__)
n0 = round(s * 50)
print('best frame', n0 + best, 't', (n0 + best) / 50, 'ssim', vals[best])
for i in range(max(0, best - 4), min(len(vals), best + 5)): print(' ', n0 + i, (n0 + i) / 50, vals[i])
