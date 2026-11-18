#!/usr/bin/env python3
"""Make tiny placeholder clips (ffmpeg testsrc, 3 s, 9:16) next to the demo sidecars.

Optional: without ffmpeg the demo brands stay JSON-only and everything still works.
Clips are gitignored; run this again after a fresh clone.
"""
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        print('ffmpeg not found: demo brands stay JSON-only.')
        return 0
    made = 0
    for n, sidecar in enumerate(sorted(ROOT.glob('brands/demo-*/inbox/*.json'))):
        clip = sidecar.with_suffix('.mp4')
        if clip.exists():
            continue
        subprocess.run([ffmpeg, '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=360x640:rate=24:duration=3',
                        '-f', 'lavfi', '-i', f'sine=frequency={220 + 55*n}:duration=3', '-shortest',
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-map_metadata', '-1',
                        '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', str(clip)],
                       check=True, stdin=subprocess.DEVNULL)
        made += 1
    print(f'made {made} clip(s)')
    return 0


if __name__ == '__main__':
    sys.exit(main())
