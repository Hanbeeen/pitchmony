// 로고를 만든다: node logo/make.js [폴더]. 글자는 글꼴이 아니라 직접 그린 선이다. PNG는 이 SVG를 브라우저로 찍은 것이다
const fs=require('fs'),path=require('path'),OUT=process.argv[2]||__dirname,INK='#f4f3ef';
// 글자를 선으로 그린다. 기준선 y=0, 소문자 높이 X
function word(txt,{w=15,R=32,A=26,cap='round',col=INK,over={},gap=0,X=64,asc=104,desc=38,small=0}={}){
  const f=w/2,b=cap==='round'?0:f; // butt일 때 끝을 맞춘다
  const top=-X-(cap==='round'?0:f),base=cap==='round'?0:f;const L={
   p:()=>({d:`M0 ${top}V${desc}M0 ${-X/2}a${R} ${X/2} 0 1 0 ${2*R} 0a${R} ${X/2} 0 1 0 ${-2*R} 0`,W:2*R,l:'s',r:'o'}),
   i:()=>({d:`M0 ${top}V${base}`,dot:[0,-X-16-w],W:0,l:'s',r:'s'}),
   t:()=>({d:`M0 ${-X-26}V-19Q0 0 19 0H26M-15 ${-X}H26`,W:24,l:'t',r:'t'}),
   c:()=>{const k=Math.cos(.82),s=Math.sin(.82);return{d:`M${R+R*k} ${-X/2-X/2*s}A${R} ${X/2} 0 1 0 ${R+R*k} ${-X/2+X/2*s}`,W:R+R*k,l:'o',r:'c'}},
   h:()=>({d:`M0 ${-asc}V${base}M0 ${-X+A}a${A} ${A} 0 0 1 ${2*A} 0V${base}`,W:2*A,l:'s',r:'s'}),
   m:()=>{const a=A*.86;return{d:`M0 ${top}V${base}M0 ${-X+a}a${a} ${a} 0 0 1 ${2*a} 0V${base}M${2*a} ${-X+a}a${a} ${a} 0 0 1 ${2*a} 0V${base}`,W:4*a,l:'s',r:'s'}},
   o:()=>({d:`M0 ${-X/2}a${R} ${X/2} 0 1 0 ${2*R} 0a${R} ${X/2} 0 1 0 ${-2*R} 0`,W:2*R,l:'o',r:'o'}),
   n:()=>({d:`M0 ${top}V${base}M0 ${-X+A}a${A} ${A} 0 0 1 ${2*A} 0V${base}`,W:2*A,l:'s',r:'s'}),
   y:()=>({d:`M0 ${top}V${-A}a${A} ${A} 0 0 0 ${2*A} 0M${2*A} ${top}V${desc-A}a${A} ${A} 0 0 1 ${-A} ${A}H${A*.45}`,W:2*A,l:'s',r:'s'})};
  const G={ss:36,so:29,os:29,oo:22,st:33,ts:27,to:20,cs:26,oc:22,ct:20,tc:20,sc:29,co:20,ot:24};let x=0,o='',pr=null;
  for(const ch of txt){const g={...L[ch](),...(over[ch]?.({X,R,A,w,f,desc,asc,top,base})||{})};if(pr)x+=(G[pr+g.l]??28)+w*.55+gap-6+(g.l==='t'?Math.max(0,w-15)*.5:0);o+=`<g transform="translate(${x.toFixed(1)} 0)">`+(g.d?`<path d="${g.d}" fill="none" stroke="${g.col||col}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`:'')+(g.dot?`<circle cx="${g.dot[0]}" cy="${g.dot[1]}" r="${w*.66}" fill="${g.dotc||col}"/>`:'')+(g.x||'')+'</g>';x+=g.W;pr=g.r;}
  return{g:o,W:x,w};
}
const D1=[[0,'#e6625d'],[.24,'#f0955f'],[.5,'#f7d269'],[.7,'#dcd9c2'],[.84,'#9db8e8'],[1,'#6290e7']],L1=[[0,'#d8504b'],[.26,'#e07f3f'],[.5,'#e2a92a'],[.7,'#a9ab98'],[.84,'#7797cf'],[1,'#3f70d3']];
const st=a=>a.map(([o,c],i)=>`<stop offset="${o}" stop-color="${c}"/>`).join('');
const M='M0 0V-50a14 14 0 0 1 28 0V-16a14 14 0 0 0 28 0V-70a14 14 0 0 1 28 0V0';
const mk=(id,stops)=>{const W=word('pitchmony',{col:'currentColor',w:15,over:{m:()=>({d:null,W:84,x:`<path d="${M}" fill="none" stroke="url(#${id})" stroke-width="15" stroke-linecap="round"/>`})}});
 const g=W.g.replace(/<g transform="translate\(([\d.]+) 0\)"><path/g,'<g transform="translate($1 0)"><path');return{W:W.W,g,defs:`<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="84" y2="0">${stops}</linearGradient></defs>`}};
const svg=(id,stops,attr='')=>{const q=mk(id,stops),P=8;return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-P} -114 ${(q.W+2*P).toFixed(1)} 162"${attr}>${q.defs}${q.g}</svg>`};
const SYM='M17 68V45a11 11 0 0 1 22 0V63a11 11 0 0 0 22 0V35a11 11 0 0 1 22 0V56';
const icon=(k,r,bg='#17181b')=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="13" y1="0" x2="87" y2="0">${st(D1)}</linearGradient></defs>${bg?`<rect width="100" height="100" rx="${r}" fill="${bg}"/>`:''}<g transform="translate(50 50) scale(${k}) translate(-50 -48)"><path d="${SYM}" fill="none" stroke="url(#g)" stroke-width="12" stroke-linecap="round"/></g></svg>`;
const W=(f,t)=>fs.writeFileSync(path.join(OUT,f),t);
W('pitchmony-dark.svg',svg('m',st(D1),' style="color:#f4f3ef"'));W('pitchmony-light.svg',svg('m',st(L1),' style="color:#17181b"'));W('icon.svg',icon(1,22.5));W('icon-full.svg',icon(1,0));W('icon-mask.svg',icon(.8,0));
