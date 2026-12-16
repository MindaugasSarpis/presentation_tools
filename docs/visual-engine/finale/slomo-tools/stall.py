#!/usr/bin/env python3
"""stall.py VIDEO START END [GAP=0.5] -> how much the picture changes: per half second, the mean SSIM (ffmpeg, yuv)
between each frame and the frame GAP s later. 1.000 is a still picture; lower is more change."""
import subprocess, re, sys, tempfile, json
v, s, e = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]); gap = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
f = tempfile.mktemp(suffix='.log', dir='/tmp/lppm-slomo/work6')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{s:.3f}', '-t', f'{e - s:.3f}', '-i', v, '-ss', f'{s + gap:.3f}', '-t', f'{e - s:.3f}', '-i', v, '-lavfi', f'[0:v][1:v]ssim=stats_file={f}', '-f', 'null', '-'], check=True)
vals = [float(re.search(r'All:([\d.]+)', l).group(1)) for l in open(f)]
out = {}
for i in range(0, len(vals), 25):
    out[round(s + i / 50, 2)] = round(sum(vals[i:i + 25]) / len(vals[i:i + 25]), 4)
print(json.dumps(out))
