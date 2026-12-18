#!/usr/bin/env python3
"""Draws the BottleBook icon (navy circle, cream PET bottle, gold cap/label) - same family as the other Manokshmi icons."""
from PIL import Image, ImageDraw
import math,sys
NAVY=(30,45,85,255);GOLD=(187,148,53,255);CREAM=(248,246,240,255)
S=2048
def star(d,cx,cy,r,col):
    pts=[]
    for i in range(8):
        a=math.pi/2*i/2-math.pi/2;rr=r if i%2==0 else r*0.22
        pts.append((cx+rr*math.cos(a*1)*1,cy+rr*math.sin(a)))
    # proper 4-point star
    pts=[(cx,cy-r),(cx+r*0.2,cy-r*0.2),(cx+r,cy),(cx+r*0.2,cy+r*0.2),(cx,cy+r),(cx-r*0.2,cy+r*0.2),(cx-r,cy),(cx-r*0.2,cy-r*0.2)]
    d.polygon(pts,fill=col)
def draw():
    im=Image.new('RGBA',(S,S),(0,0,0,0));d=ImageDraw.Draw(im)
    k=S/1024
    def R(x0,y0,x1,y1,r,fill):d.rounded_rectangle([x0*k,y0*k,x1*k,y1*k],radius=r*k,fill=fill)
    d.ellipse([30*k,30*k,994*k,994*k],fill=NAVY)
    # bottle
    R(436,215,588,262,18,GOLD)                      # cap
    R(448,258,576,380,10,CREAM)                     # neck
    d.polygon([(448*k,370*k),(576*k,370*k),(690*k,470*k),(334*k,470*k)],fill=CREAM)  # shoulder
    R(334,430,690,845,78,CREAM)                     # body
    d.rectangle([334*k,600*k,690*k,720*k],fill=GOLD) # label band
    R(380,640,644,656,8,NAVY);R(380,676,560,692,8,NAVY)
    R(448,330,576,346,6,GOLD)                       # neck ring
    star(d,790*k,300*k,92*k,GOLD);star(d,852*k,420*k,42*k,GOLD);star(d,745*k,185*k,34*k,GOLD)
    return im
big=draw()
out='src-tauri/icons/'
for n,px in (('icon-32.png',32),('icon-192.png',192),('icon-512.png',512)):
    big.resize((px,px),Image.LANCZOS).save(out+n)
big.resize((256,256),Image.LANCZOS).save(out+'icon.ico',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
print('icons written')
