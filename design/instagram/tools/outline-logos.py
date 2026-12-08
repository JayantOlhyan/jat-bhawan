"""Outline logo text using HarfBuzz shaping and FontTools; run from repo root.
Requires hb-shape and Python fontTools. No fonts need installing on the system.
"""
from pathlib import Path
import json, subprocess, re, shutil
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
root=Path('design/instagram'); source=root/'logos/source';source.mkdir(exist_ok=True)
for p in (root/'logos').glob('*.svg'):
 src=source/p.name
 if not src.exists():shutil.copyfile(p,src)
 def outline(m):
  attr,text=m.groups();attrs=dict(re.findall(r'([\w-]+)="([^"]*)"',attr))
  fontpath=root/'fonts'/('Mukta-Regular.ttf' if attrs.get('font-family')=='Mukta' else 'TiroDevanagariHindi-Regular.ttf')
  font=TTFont(fontpath);gs=font.getGlyphSet();upm=font['head'].unitsPerEm;size=float(attrs['font-size']);scale=size/upm
  shaped=json.loads(subprocess.check_output(['hb-shape',str(fontpath),text,'--output-format=json'],text=True))
  advance=sum(g['ax'] for g in shaped);x=float(attrs['x']);y=float(attrs['y'])
  if attrs.get('text-anchor')=='middle':x-=advance*scale/2
  xpos=0;parts=[]
  for g in shaped:
   pen=SVGPathPen(gs);gs[g['g']].draw(pen);path=pen.getCommands()
   if path:parts.append(f'<path transform="translate({xpos+g["dx"]} {g["dy"]})" d="{path}"/>')
   xpos+=g['ax']
  return f'<g aria-label="{text}" fill="{attrs["fill"]}" transform="translate({x} {y}) scale({scale} {-scale})">'+''.join(parts)+'</g>'
 p.write_text(re.sub(r'<text\s+(.*?)>(.*?)</text>',outline,src.read_text()))
 print(p)
