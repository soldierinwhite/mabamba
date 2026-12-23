"""python tools/sheet.py out.png WxH cols a.png b.png ...   contact sheet through the headless browser"""
import sys,subprocess,os
o,sz,c,*f=sys.argv[1:]; W,H=map(int,sz.split('x')); c=int(c); r=-(-len(f)//c)
open('tools/sheet.html','w').write('<body style="margin:0;display:grid;grid-template-columns:repeat(%d,%dpx);font:14px sans-serif">'%(c,W)+''.join(f'<div style="position:relative;height:{H}px"><img src="/{x}" style="width:{W}px;height:{H}px;object-fit:cover"><b style="position:absolute;left:4px;top:2px;color:#fff;text-shadow:0 0 3px #000">{os.path.basename(x)[:-4]}</b></div>' for x in f))
subprocess.run([sys.executable,'tools/shot.py','http://localhost:8765/tools/sheet.html','--size',f'{W*c}x{H*r}','wait:.6','shot:'+o])
