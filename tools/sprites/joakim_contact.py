#!/usr/bin/env python3
"""Contact sheet: Joakim stacked into the car (wells, wheels, body, person, door), x4, Victoria for scale.
First cell: seated with the door closed (hidden). Usage: python3 tools/sprites/joakim_contact.py [dir] OUT.png"""
import sys, json
from PIL import Image
d=sys.argv[1]; out=sys.argv[2]
car=Image.open(f'{d}/delorean.png'); m=json.load(open(f'{d}/delorean.json'))
pj=Image.open(f'{d}/joakim.png'); jm=json.load(open(f'{d}/joakim.json'))
CW,CH=128,64
def cell(row,col,sheet=car): return sheet.crop((col*CW,row*CH,(col+1)*CW,(row+1)*CH))
wells=cell(5,0); wheels=cell(4,0); body_open=cell(2,1); door_open=cell(3,6)
frames=[]
for c in range(pj.width//CW):
    f=Image.new('RGBA',(CW,CH),(233,238,242,255))
    for l in (wells,wheels,body_open,cell(0,c,pj),door_open): f.alpha_composite(l)
    frames.append(f)
# also seated with door closed
f=Image.new('RGBA',(CW,CH),(233,238,242,255))
for l in (wells,wheels,cell(2,0),cell(0,0,pj),cell(3,0)): f.alpha_composite(l)
frames.insert(0,f)
vic=Image.open('assets/sprites/victoria.png').crop((0,0,24,32))
S=4; per=4
rows=[frames[i:i+per] for i in range(0,len(frames),per)]
sh=Image.new('RGBA',(per*(CW*S+8)+8,len(rows)*(CH*S+8)+8),(233,238,242,255))
for r,row in enumerate(rows):
    for c,f in enumerate(row):
        f=f.copy()
        if c==0: f.alpha_composite(vic,(0,CH-32))
        sh.alpha_composite(f.resize((CW*S,CH*S),Image.NEAREST),(8+c*(CW*S+8),8+r*(CH*S+8)))
sh.save(out)
