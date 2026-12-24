"""Records every spoken line with Kokoro (Apache 2.0), as art/voice/<id>.mp3, and lists them in src/data/recorded.js.
   node tools/voice/lines.mjs > lines.json
   python tools/voice/speak.py lines.json <folder with kokoro-v1.0.onnx and voices-v1.0.bin> <game folder> [part of]
   Lines already recorded are kept, and files no line uses any more are removed. Then check them: python tools/voice/check.py"""
import sys, os, json, glob, subprocess
import numpy as np
from kokoro_onnx import Kokoro
LINES, MODEL, GAME = sys.argv[1:4]; PART, OF = (int(x) for x in sys.argv[4:6]) if len(sys.argv) > 5 else (0, 1)
# voice, pace, and how far it is moved up or down, in semitones
CAST = {'narrator': ('bm_george', .93, -1), 'felix': ('bm_fable', .97, 0), 'vera': ('bf_emma', .92, -.6), 'iris': ('bf_isabella', 1.0, .6)}
MOOD = {'calm': 1, 'guarded': .97, 'shaken': .91, 'angry': 1.05}
RATE = 24000
MOST = 3.9 # words a second
out = f'{GAME}/art/voice'; os.makedirs(out, exist_ok=True); lines = json.load(open(LINES))

def record(k, line):
    voice, pace, up = CAST[line['who']]; p = 2 ** (up / 12)
    speed = pace * MOOD.get(line['mood'], 1) / p
    a, rate = k.create(line['say'], voice=voice, speed=speed, lang='en-gb'); assert rate == RATE
    words = len(line['say'].replace('-', ' ').split()) / (len(a) / RATE / p)
    if words > MOST: a, _ = k.create(line['say'], voice=voice, speed=speed * MOST / words, lang='en-gb') # some lines come out rushed
    if up: a = np.interp(np.arange(0, len(a) - 1, p), np.arange(len(a)), a)
    loud = np.sqrt(np.convolve(a ** 2, np.ones(480) / 480, 'same')); on = np.flatnonzero(loud > .012)
    a = a[max(0, on[0] - 700):on[-1] + 3600]; loud = np.sqrt(np.convolve(a ** 2, np.ones(4800) / 4800, 'same'))
    a = a * (.115 / np.sqrt((loud[loud > .02] ** 2).mean()))                   # every line as loud as the next
    peak = np.abs(a).max(); a = np.tanh(a * 1.05) if peak > .9 else a          # a soft ceiling
    fade = np.minimum(1, np.minimum(np.arange(len(a)) / 240, np.arange(len(a))[::-1] / 1200)); a = (a * fade).clip(-1, 1)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', 'highpass=f=70', '-c:a', 'libmp3lame', '-q:a', '5', '-map_metadata', '-1', f"{out}/{line['id']}.mp3"], input=(a * 32767).astype('<i2').tobytes(), check=True)

todo = [l for i, l in enumerate(lines) if i % OF == PART and not os.path.exists(f"{out}/{l['id']}.mp3")]
if todo:
    k = Kokoro(f'{MODEL}/kokoro-v1.0.onnx', f'{MODEL}/voices-v1.0.bin')
    for n, line in enumerate(todo): record(k, line); print(n + 1, len(todo), line['who'], line['say'][:60], flush=True)
if PART == 0:
    known = {l['id'] for l in lines}
    for f in glob.glob(f'{out}/*.mp3'):
        if os.path.basename(f)[:-4] not in known: os.remove(f)
    seconds = {}
    for l in lines:
        f = f"{out}/{l['id']}.mp3"
        if os.path.exists(f): seconds[l['id']] = round(float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout), 1)
    open(f'{GAME}/src/data/recorded.js', 'w').write('// Written by tools/voice/speak.py: the recorded lines, and how many seconds each lasts.\nexport const recorded = ' + json.dumps(seconds, separators=(',', ':')) + ';\n')
    print(len(seconds), 'of', len(lines), 'recorded,', round(sum(seconds.values()) / 60, 1), 'minutes')
