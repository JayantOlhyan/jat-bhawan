// Run from repository root: node design/instagram/tools/export.mjs
// Browser renders local artwork only; no service sign-in or live website changes.
import { chromium } from '@playwright/test';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root=process.cwd(), dir=path.join(root,'design/instagram');
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1});
const failures=[],checks=[];
try{
 const manifest=JSON.parse(await readFile(path.join(dir,'asset-manifest.json'),'utf8'));
 for(const m of manifest){
  await page.setViewportSize({width:m.width,height:m.height});
  await page.goto(pathToFileURL(path.join(dir,m.source)).href);
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
  const check=await page.evaluate(()=>{
   const canvas=document.querySelector('.canvas'),foot=document.querySelector('.foot'),body=document.querySelector('.body');
   const b=body.getBoundingClientRect(),f=foot.getBoundingClientRect();
   const storySafe=!canvas.classList.contains('story')||[document.querySelector('.title'),body,document.querySelector('.cta')].every(el=>{const r=el.getBoundingClientRect();return r.top>=300&&r.bottom<=1450&&r.left>=90&&r.right<=900;});
   return {storySafe,width:canvas.offsetWidth,height:canvas.offsetHeight,fonts:[document.fonts.check('38px Mukta'),document.fonts.check('86px Tiro')],overlap:b.bottom>f.top-8,overflow:canvas.scrollHeight>canvas.clientHeight};
  });
  checks.push({id:m.id,...check});
  if(!check.storySafe||check.overlap||check.overflow||check.fonts.includes(false))failures.push(m.id);
  await page.locator('.canvas').screenshot({path:path.join(dir,m.export)});
 }
 for(const folder of ['logos','highlights']){
  for(const file of (await readdir(path.join(dir,folder))).filter(n=>n.endsWith('.svg'))){
   const content=await readFile(path.join(dir,folder,file),'utf8');
   const [,w,h]=content.match(/width="(\d+)" height="(\d+)"/);
   const size=folder==='highlights'?1080:Math.max(1080,Number(w));
   const height=Math.round(Number(h)/Number(w)*size);
   await page.setViewportSize({width:size,height});
   await page.setContent(`<style>*{margin:0;padding:0}svg{width:${size}px;height:${height}px;display:block}</style>${content}`);
   await page.screenshot({path:path.join(dir,'exports',`${folder}-${file.replace('.svg','.png')}`),omitBackground:true});
  }
 }
 await page.setViewportSize({width:1080,height:1080});
 const icon=await readFile(path.join(dir,'logos/icon-primary.svg'),'utf8');
 await page.setContent(`<style>*{margin:0}svg{width:1080px;height:1080px;display:block}</style>${icon}`);
 await page.screenshot({path:path.join(dir,'exports/profile.png'),omitBackground:true});
 const board=[];
 for(const width of [390,1440]){
  await page.setViewportSize({width,height:1000});
  await page.goto(pathToFileURL(path.join(root,'design/brand-board.html')).href);
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
  board.push({width,...await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,brokenImages:[...document.images].filter(i=>!i.naturalWidth).length,fonts:[document.fonts.check('25px Mukta'),document.fonts.check('55px Tiro')]}))});
  await page.screenshot({path:path.join(root,`design/brand-board-${width}.png`),fullPage:true});
 }
 await page.setViewportSize({width:1440,height:1160});
 await page.goto(pathToFileURL(path.join(root,'design/brand-preview.html')).href);
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
 await page.screenshot({path:path.join(root,'design/brand-preview.png')});
 await writeFile(path.join(dir,'render-checks.json'),JSON.stringify({checks,board,failures},null,2));
 console.log(JSON.stringify({templates:checks.length,board,failures},null,2));
 if(failures.length||board.some(x=>x.scrollWidth>x.clientWidth||x.brokenImages))process.exitCode=1;
}finally{await browser.close()}
