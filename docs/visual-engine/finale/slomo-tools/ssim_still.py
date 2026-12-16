#!/usr/bin/env python3
"""ssim_still.py A.png B.png -> SSIM of two stills in rgb24, yuv420p (ffmpeg's All) and gray (luma only)"""
import subprocess, re, sys, json
a, b = sys.argv[1:3]
out = {}
for fmt in ('rgb24', 'yuv420p', 'gray'):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-i', a, '-i', b, '-filter_complex', f'[0:v]format={fmt}[a];[1:v]format={fmt}[b];[a][b]ssim', '-f', 'null', '-'], capture_output=True, text=True)
    out[fmt] = float(re.search(r'All:([\d.]+)', r.stderr).group(1))
print(json.dumps(out))
