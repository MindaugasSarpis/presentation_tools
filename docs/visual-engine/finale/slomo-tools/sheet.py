#!/usr/bin/env python3
"""sheet.py VIDEO OUT.png --times t1,t2,... [--crop w:h:x:y] [--cols 2] [--scale W] [--label-offset 0]
One tile per time (frame index round(t*fps)), labelled with the clip's seconds."""
import argparse, subprocess, tempfile, os, sys
p = argparse.ArgumentParser()
p.add_argument('video'); p.add_argument('out')
p.add_argument('--times', required=True); p.add_argument('--crop', default='')
p.add_argument('--cols', type=int, default=2); p.add_argument('--scale', type=int, default=0)
p.add_argument('--fps', type=float, default=50); p.add_argument('--notes', default='')
a = p.parse_args()
times = [float(t) for t in a.times.split(',')]
notes = a.notes.split('|') if a.notes else []
d = tempfile.mkdtemp(prefix='sheet-', dir='/tmp/lppm-slomo/work')
for i, t in enumerate(times):
    n = round(t * a.fps)
    vf = [f"select='eq(n\\,{n})'"]
    if a.crop: vf.append(f'crop={a.crop}')
    if a.scale: vf.append(f'scale={a.scale}:-2')
    lab = f'{t:.2f} s' + (f'  {notes[i]}' if i < len(notes) and notes[i] else '')
    vf.append(f"drawtext=text='{lab}':x=10:y=10:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.65:boxborderw=6")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, t - 1):.3f}', '-i', a.video, '-vf', ','.join(vf).replace(f"eq(n\\,{n})", f"eq(n\\,{n - round(max(0, t - 1) * a.fps)})"), '-fps_mode', 'vfr', '-frames:v', '1', os.path.join(d, f'{i:03d}.png')], check=True)
rows = -(-len(times) // a.cols)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(d, '%03d.png'), '-vf', f'tile={a.cols}x{rows}:padding=4:color=0x202020', '-frames:v', '1', a.out], check=True)
print(a.out)
