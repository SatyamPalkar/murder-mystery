import sys; ids=sys.argv[1:]; sys.path.insert(0,'.')
from faces import *
for id in ids:
    reset(); portrait.__defaults__[-1].clear(); p=CAST[id](); studio(p); portrait(p,'calm',0,f'mood/{id}-big.png',480,576,32)
