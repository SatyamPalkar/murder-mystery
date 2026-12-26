"""The shapes lips make during every recorded line, heard by Rhubarb Lip Sync 1.14 (MIT). Writes art/live/<guest>.lips.json.
   python tools/live/lips.py lines.json <folder with rhubarb> <game folder>      lines.json: node tools/voice/lines.mjs
   A line is a run of pairs: a shape, and how long it lasts as a character (code 35 for nothing, one more for each hundredth of a second)."""
import sys,re,json,os,subprocess,tempfile
from concurrent.futures import ThreadPoolExecutor
LINES,RHUBARB,GAME=sys.argv[1:4]
SHAPES={'PP':'p','FF':'f','TH':'t','DD':'d','kk':'k','CH':'c','SS':'s','nn':'n','RR':'r','aa':'a','E':'e','I':'i','O':'o','U':'u'}; REST,WEAK_E,WEAK_H='_','x','h'
M={'P':'PP','B':'PP','M':'PP','F':'FF','V':'FF','TH':'TH','DH':'TH','T':'DD','D':'DD','K':'kk','G':'kk','NG':'kk','HH':'kk','CH':'CH','JH':'CH','SH':'CH','ZH':'CH','S':'SS','Z':'SS','N':'nn','L':'nn','R':'RR','ER':'RR','AA':'aa','AE':'aa','AH':'aa','EH':'E','IH':'I','IY':'I','Y':'I','AO':'O','UH':'U','UW':'U','W':'U'}
TWO={'AY':('aa','I'),'AW':('aa','U'),'EY':('E','I'),'OW':('O','U'),'OY':('O','I')}
def heard(line):
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f"{GAME}/art/voice/{line['id']}.mp3",'-ar','16000','-ac','1',f'{d}/a.wav'],check=True); open(f'{d}/a.txt','w').write(line['say'])
        subprocess.run([f'{RHUBARB}/rhubarb','--logFile',f'{d}/log','--logLevel','trace','--threads','1','-q','-d',f'{d}/a.txt','-o',f'{d}/out',f'{d}/a.wav'],check=True,capture_output=True); log=open(f'{d}/log').read()
    out=''; now=0
    def add(c,end):
        nonlocal out,now
        n=round(end*100)-now; now+=max(0,n)
        while n>0: out+=c+chr(35+min(n,90)); n-=90
    for x,y,z in re.findall(r'##phone\[([\d.]+)-([\d.]+)\]: (\S+)',log):
        x,y=float(x),float(y)
        if round(x*100)>now: add(REST,x)
        if z in TWO: add(SHAPES[TWO[z][0]],x+(y-x)*.6); add(SHAPES[TWO[z][1]],y)
        elif z=='Schwa': add(WEAK_E,y)
        elif z=='HH': add(WEAK_H,y)
        elif z in M: add(SHAPES[M[z]],y)
        else: add(REST,y)
    return out
lines=json.load(open(LINES))
for who in('vera','felix','iris'):
    path=f'{GAME}/art/live/{who}.lips.json'; old=json.load(open(path)) if os.path.exists(path) else {}; mine=[l for l in lines if l['who']==who]
    with ThreadPoolExecutor(int(os.environ.get('JOBS','4'))) as pool: new=dict(zip([l['id'] for l in mine],pool.map(lambda l:old.get(l['id']) or heard(l),mine)))
    json.dump(new,open(path,'w'),separators=(',',':'),ensure_ascii=False); print(who,len(new),os.path.getsize(path),[l['say'] for l in mine if len(new[l['id']])<12],flush=True)
