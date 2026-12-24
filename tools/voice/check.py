"""Listens to every recorded line with Whisper and lists the ones it does not hear as written, worst first.
   python tools/voice/check.py lines.json <game folder> <sherpa-onnx whisper folder> [part of]
   Names and odd words are often misheard, so read the list: only a line with words missing or garbled needs recording again."""
import sys, os, re, json, subprocess
import numpy as np, sherpa_onnx
LINES, GAME, ASR = sys.argv[1:4]; PART, OF = (int(x) for x in sys.argv[4:6]) if len(sys.argv) > 5 else (0, 1)
f = lambda n: next(os.path.join(ASR, x) for x in sorted(os.listdir(ASR)) if x.endswith(n))
ear = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f('encoder.int8.onnx'), decoder=f('decoder.int8.onnx'), tokens=f('tokens.txt'), language='en', num_threads=2)
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
def number(m):
    n = int(m.group()); return ONES[n] if n < 20 else ('twenty thirty forty fifty'.split()[n // 10 - 2] + (' ' + ONES[n % 10] if n % 10 else '')) if n < 60 else m.group()
def words(s):
    s = s.lower().replace('£', ' ').replace('-', ' ').replace('’', "'").replace(',000', ' thousand'); s = re.sub(r'(\d)00\b', r'\1 hundred', s); s = re.sub(r':0(\d)', r' oh \1', s); s = re.sub(r'\d+(?=st|nd|rd|th)', '', s)
    return re.sub(r"[^a-z' ]", ' ', re.sub(r'\d+', number, s.replace(':', ' '))).replace("'", '').split()
def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1): prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]
found = []
for i, l in enumerate(json.load(open(LINES))):
    if i % OF != PART: continue
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', f"{GAME}/art/voice/{l['id']}.mp3", '-ar', '16000', '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.float32); text = ''
    for at in range(0, len(a), 16000 * 28): # Whisper hears at most thirty seconds at a time
        s = ear.create_stream(); s.accept_waveform(16000, a[at:at + 16000 * 28]); ear.decode_stream(s); text += ' ' + s.result.text
    said, heard = words(l['say']), words(text); wrong = distance(said, heard)
    found.append((wrong / max(1, len(said)), wrong, l['id'], l['who'], l['say'], text.strip()))
found.sort(reverse=True)
print(len(found), 'lines,', sum(1 for x in found if not x[1]), 'heard word for word, overall', round(100 * sum(x[1] for x in found) / sum(len(words(x[4])) for x in found), 1), '% of words different')
for x in found:
    if x[1]: print(f'{x[0]:.2f} {x[1]} {x[2]} {x[3]}\n   said  {x[4]}\n   heard {x[5]}')
