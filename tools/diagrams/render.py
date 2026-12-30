"""Render trusted local SVGs. Inspect text ink after font substitution."""
import sys, gi
from pathlib import Path
from xml.etree import ElementTree as ET
gi.require_version("Rsvg", "2.0")
from gi.repository import Rsvg
errors=[]
for arg in sys.argv[1:]:
    path=Path(arg)
    root=ET.parse(path).getroot()
    w,h=map(float,root.get('viewBox').split()[2:])
    svg=Rsvg.Handle.new_from_file(str(path))
    rect=Rsvg.Rectangle()
    rect.width,rect.height=w,h
    boxes=[]
    for t in root.iter('{http://www.w3.org/2000/svg}text'):
        if not t.get('id'): continue
        _,ink,_=svg.get_geometry_for_layer('#'+t.get('id'),rect)
        x,y=ink.x,ink.y
        r,b=x+ink.width,y+ink.height
        label=t.text
        if min(x,y,w-r,h-b)<3 or r-x<=0: errors.append((arg,label,'bounds'))
        for X,Y,R,B,name in boxes:
            if min(r,R)>max(x,X) and min(b,B)>max(y,Y): errors.append((arg,name,label))
        boxes.append((x,y,r,b,label))
    for width in [360,640,1280]:
        root.set("width",str(width))
        root.set("height",str(round(width*h/w)))
        ET.register_namespace("", "http://www.w3.org/2000/svg")
        Rsvg.Handle.new_from_data(ET.tostring(root)).get_pixbuf().savev(str(path.with_suffix(".%d.png"%width)),"png",[],[])
    print(path.name,len(boxes),'labels')
if errors: sys.exit(str(errors))
