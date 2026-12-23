"""Turns tests/results.json and tests/shots into one page the owner can open: python3 tools/report.py"""
import base64, html, json, pathlib, collections
root = pathlib.Path(__file__).resolve().parent.parent
results = json.loads((root / 'tests/results.json').read_text())
SPOILERS = {'Whole tables, from the last vote to the ending', 'Questioning the guests', 'The four puzzles', 'Naming the killer', 'Endings and the reveal', 'Staged moments in the house', 'The case can be solved from a new game', 'Every ending can be reached', 'The story fits together', 'Charges are judged fairly', 'Naming the wrong person has a price', 'Puzzles accept the right answer and nothing else'}
LABEL = {'pass': 'Passed', 'fail': 'Failed', 'not_tested': 'Not tested yet'}
count = collections.Counter(r['status'] for r in results)
groups = collections.OrderedDict()
for r in results: groups.setdefault(r['group'], []).append(r)
def shot(r, spoil):
    p = r.get('screenshot') and root / r['screenshot']
    if not p or not p.exists(): return ''
    data = base64.b64encode(p.read_bytes()).decode()
    return f'<img class="{"sp" if spoil else ""}" loading="lazy" alt="Screenshot: {html.escape(r["name"])}" src="data:image/jpeg;base64,{data}">'
def row(r, spoil):
    detail = f'<p>{html.escape(r["detail"])}</p>' if r['detail'] and r['status'] != 'pass' else ''
    return f'<li class="{r["status"]}"><b>{LABEL[r["status"]]}</b><div><span>{html.escape(r["name"])}</span>{detail}{shot(r, spoil)}</div></li>'
def section(name, rows):
    c = collections.Counter(r['status'] for r in rows); spoil = name in SPOILERS
    tally = ', '.join(f'{c[k]} {LABEL[k].lower()}' for k in LABEL if c[k])
    return f'<details {"open" if c["fail"] or c["not_tested"] else ""} data-bad="{int(bool(c["fail"] or c["not_tested"]))}"><summary><span>{html.escape(name)}{" <em>Spoilers</em>" if spoil else ""}</span><small>{tally}</small></summary><ul>{"".join(row(r, spoil) for r in rows)}</ul></details>'
order = sorted(groups.items(), key=lambda kv: 0 if any(r['status'] == 'fail' for r in kv[1]) else 1 if kv[0] == 'Not tested' else 2)
total = len(results)
page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Blackmere test results</title>
<meta name="claude:search" content="Every test of the new Death at Blackmere game: what was checked, whether it passed, failed or is still untested, with screenshots from the game. Grouped list that opens and closes, with a switch to show pictures that give away the mystery. Test report, QA results.">
<meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{{color-scheme:dark}}*{{box-sizing:border-box;min-width:0}}
body{{margin:0;background:#0b141b;color:#f3eadb;font:17px/1.5 Georgia,"Times New Roman",serif;overflow-x:clip}}
main{{max-width:1000px;margin:auto;padding:28px max(16px,3vw) 60px}}
h1{{font-weight:400;font-size:clamp(32px,5vw,46px);line-height:1.05;margin:0 0 20px}}
.sum{{display:flex;flex-wrap:wrap;gap:8px 40px;margin-bottom:14px}}.sum div{{font-size:16px;color:#b5bfc2}}.sum b{{display:block;font-weight:400;font-size:44px;line-height:1.1;color:#f3eadb}}
.bar{{display:flex;height:14px;gap:2px;margin-bottom:20px}}.bar i{{display:block;min-width:4px}}
.bar .pass{{background:#5fb48a}}.bar .fail{{background:#e2604f}}.bar .not_tested{{background:#d9b25f}}
.tools{{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}}
button{{font:inherit;font-size:16px;min-height:44px;padding:6px 16px;color:#f3eadb;background:#13212a;border:1px solid #3a4a50;cursor:pointer}}button[aria-pressed=true]{{background:#e9c27c;color:#1a130a}}
button:focus-visible,summary:focus-visible{{outline:2px solid #fff}}
details{{border-top:1px solid #2c3b42}}summary{{display:flex;flex-wrap:wrap;gap:2px 16px;justify-content:space-between;padding:13px 0;cursor:pointer;font-size:20px;list-style:none}}
summary small{{font-size:15px;color:#b5bfc2}}em{{font-style:normal;font-size:14px;border:1px solid #8d7348;color:#e9c27c;padding:1px 7px;margin-left:8px}}
ul{{list-style:none;margin:0 0 20px;padding:0}}li{{display:grid;grid-template-columns:120px 1fr;gap:12px;padding:9px 0;border-top:1px solid #1b2a32}}
li b{{font-weight:400;font-size:15px;color:#7fcfa6}}li.fail b{{color:#ff8b7a}}li.not_tested b{{color:#e9c27c}}li p{{margin:3px 0;color:#b5bfc2;font-size:15px;overflow-wrap:anywhere}}
img{{display:block;max-width:100%;max-height:420px;margin-top:9px;border:1px solid #2c3b42}}img.sp{{display:none}}body.spoil img.sp{{display:block}}
@media(max-width:560px){{li{{grid-template-columns:1fr;gap:2px}}}}
</style></head><body><main><h1>Blackmere test results</h1>
<div class="sum"><div><b>{count['pass']}</b>passed</div><div><b>{count['fail']}</b>failed</div><div><b>{count['not_tested']}</b>not tested yet</div></div>
<div class="bar" role="img" aria-label="{count['pass']} of {total} passed">{''.join(f'<i class="{k}" style="width:{100 * count[k] / total}%"></i>' for k in LABEL if count[k])}</div>
<div class="tools"><button id="all" aria-pressed="false">Open every group</button><button id="spoil" aria-pressed="false">Show spoiler pictures</button></div>
{''.join(section(*g) for g in order)}
</main><script>{{const all=document.querySelector('#all'),spoil=document.querySelector('#spoil');
all.onclick=()=>{{const on=all.getAttribute('aria-pressed')!=='true';all.setAttribute('aria-pressed',on);document.querySelectorAll('details').forEach(d=>d.open=on||d.dataset.bad==='1')}};
spoil.onclick=()=>{{const on=document.body.classList.toggle('spoil');spoil.setAttribute('aria-pressed',on)}}}}</script></body></html>'''
(root / 'report').mkdir(exist_ok=True)
(root / 'report/index.html').write_text(page)
print(dict(count), len(page) // 1024, 'KB')
