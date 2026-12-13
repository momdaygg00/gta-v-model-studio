// stamp(): stretch to fill an area, and no aliasing when a big picture is shrunk
import assert from 'node:assert/strict';import {stamp} from '../paint.js';
const W=128,H=128;const fresh=()=>{const a=new Uint8Array(W*H*4);for(let i=0;i<a.length;i+=4){a[i]=a[i+1]=a[i+2]=0;a[i+3]=255}return a};
const solid=(w,h,v)=>({w,h,rgba:new Uint8Array(w*h*4).fill(v)});
// 1) a 10×10 white picture stretched (sx/sy) over a 60×20 box covers exactly that box
{const a=fresh(),box={x0:30,y0:50,w:60,h:20},size=box.w/W,sy=box.h/(box.w/1);stamp(a,W,H,solid(10,10,255),{u:(box.x0+box.w/2)/W,v:(box.y0+box.h/2)/H,size,rot:0,sy});
 let inside=0,outside=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++){const w=a[4*(y*W+x)]>200,inb=x>=box.x0&&x<box.x0+box.w&&y>=box.y0&&y<box.y0+box.h;if(w&&inb)inside++;if(w&&!inb)outside++}
 assert.equal(inside,60*20);assert.equal(outside,0);console.log('ok stretch: filled',inside,'px, outside',outside)}
// 2) unchanged behaviour for a plain sticker (no sx/sy): centred, right size
{const a=fresh();stamp(a,W,H,solid(8,8,255),{u:.5,v:.5,size:.25,rot:0});let n=0;for(let i=0;i<a.length;i+=4)if(a[i]>200)n++;assert.equal(n,32*32);console.log('ok plain sticker 32×32 =',n)}
// 3) a 1-px checkerboard 256×256 shrunk to 32 px averages to mid-grey (box filter), not noise
{const st={w:256,h:256,rgba:new Uint8Array(256*256*4)};for(let y=0;y<256;y++)for(let x=0;x<256;x++){const v=((x+y)&1)?255:0,o=4*(y*256+x);st.rgba[o]=st.rgba[o+1]=st.rgba[o+2]=v;st.rgba[o+3]=255}
 const a=fresh();stamp(a,W,H,st,{u:.5,v:.5,size:.25,rot:0});let mn=255,mx=0;for(let y=52;y<76;y++)for(let x=52;x<76;x++){const v=a[4*(y*W+x)];mn=Math.min(mn,v);mx=Math.max(mx,v)}
 assert(mn>100&&mx<155,'mid grey, got '+mn+'..'+mx);console.log('ok shrink without aliasing: grey range',mn,'..',mx)}
