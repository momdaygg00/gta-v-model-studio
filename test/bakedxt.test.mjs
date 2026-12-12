// DLC=dlc.rpf node test/bakedxt.test.mjs : colour + picture baked into a DXT texture of the real car (new block encoder): changed area right, untouched blocks identical
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseYtd,decodeTexture} from '../ytd.js';import {bakeYtd,fillMasked,stamp,uvMask} from '../paint.js';
if(!process.env.DLC){console.log('skip bakedxt');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='d.rpf';const p=new Project();await p.open(b);const bytes=await p.baseBytes('x64/vehicles.rpf>wave125s_mds.ytd');
const A=await readResource(bytes),ya=parseYtd(A);
for(const name of ['eg_mk2','998_normal','body_paint']){const t=ya.textures.get(name);if(!t){console.log('(no texture',name,')');continue}const da=decodeTexture(A.data,t),w=da.width,h=da.height;
 // part whose UV area is the top-left quarter; green fill + a small picture
 const uv=new Float32Array([0,0,.5,0,.5,.5,0,.5]),idx=new Uint16Array([0,1,2,0,2,3]),mk=(W,H)=>uvMask(W,H,uv,idx,0);
 const img={w:8,h:8,rgba:new Uint8Array(8*8*4).fill(255)};
 const r=await bakeYtd(bytes,new Map([[name,(rgba,W,H)=>{const m=mk(W,H);fillMasked(rgba,m,'#00c040');stamp(rgba,W,H,img,{u:.25,v:.25,size:.1,rot:0},m)}]]));
 assert(r.report[0].changed>0,name+' changed');const B=await readResource(r.bytes),db=decodeTexture(B.data,parseYtd(B).textures.get(name));
 const px=(d,x,y)=>[...d.rgba.subarray(4*(y*w+x),4*(y*w+x)+3)],g=px(db,Math.floor(w*.1),Math.floor(h*.4)),c=px(db,Math.floor(w*.25),Math.floor(h*.25)),far=px(db,Math.floor(w*.8),Math.floor(h*.8));
 const ok=Math.abs(g[0]-0)<24&&Math.abs(g[1]-192)<24&&Math.abs(g[2]-64)<24;assert(ok,name+' fill is green: '+g);assert(c.every(v=>v>225),name+' picture is white: '+c);assert.deepEqual(far,px(da,Math.floor(w*.8),Math.floor(h*.8)),name+' far area unchanged');
 console.log('ok',name,w+'x'+h,t.format,'fill',g.join(','),'picture',c.join(','),'blocks changed',r.report[0].changed)}
console.log('ok bakedxt');
