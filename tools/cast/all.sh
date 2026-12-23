#!/bin/bash
# all.sh faces.py|sprites.py id...   Several processes at once; every finished picture is kept, so it can be started again.
s=$1; shift
one(){ t=$SECONDS; HAIR=$([ $1 = faces.py ] && echo 1 || echo .25) THREADS=1 nice -n 10 ../env/bin/python $1 $2 $3 > log-$1-$2-$3.txt 2>&1; echo "$1 $2 $3 exit $? $((SECONDS-t))s" >> all.log; }; export -f one
if [ $s = faces.py ]; then printf "$s %s big\n" "$@"; else for v in front-left,front-right,back-left,back-right front,back,left,right; do printf "$s %s $v\n" "$@"; done; fi | xargs -P 4 -L 1 bash -c 'one $0 $1 $2'
