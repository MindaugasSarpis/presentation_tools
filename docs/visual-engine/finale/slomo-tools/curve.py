#!/usr/bin/env python3
"""curve.py VIDEO START DUR OUT.json -> per-frame mean luma"""
import subprocess, re, sys, tempfile, json
v, s, d, o = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
f = tempfile.mktemp(suffix='.txt', dir='/tmp/lppm-slomo/work')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(s), '-t', str(d), '-i', v, '-vf', f'signalstats,metadata=print:key=lavfi.signalstats.YAVG:file={f}', '-f', 'null', '-'], check=True)
json.dump([float(m) for m in re.findall(r'YAVG=([\d.]+)', open(f).read())], open(o, 'w'))
