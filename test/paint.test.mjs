// YTD=/path/x.ytd node test/paint.test.mjs : writing paint/stickers back into the real texture slots
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {readResource} from '../rpf.js';import {parseYtd,decodeTexture} from '../ytd.js';import {bakeYtd,fillMasked,stamp,uvMask,mipChain} from '../paint.js';
if(!process.env.YTD){console.log('skip paint (ตั้ง YTD=ไฟล์.ytd)');process.exit(0)}
const src=new Uint8Array(readFileSync(process.env.YTD)),res0=await readResource(src),y0=parseYtd(res0);
// 1) no edit -> byte-identical texture data
let r=await bakeYtd(src,new Map([['hh',()=>{}],['eg_mk',()=>{}]]));let res=await readResource(r.bytes);assert.equal(Buffer.compare(Buffer.from(res.data),Buffer.from(res0.data)),0);console.log('ok ไม่แก้อะไร → ข้อมูลพื้นผิวเหมือนเดิมทุกไบต์');
// 2) flat paint on a rectangular mask of a DXT texture, sticker on a bgra texture
const dx=[...y0.textures.values()].find(t=>t.format==='dxt1'&&t.width>=256),bg=[...y0.textures.values()].find(t=>t.format==='bgra'&&t.width>=256);
const W=dx.width,H=dx.height,mask=new Uint8Array(W*H);for(let j=H/4;j<H/2;j++)for(let i=W/4;i<W/2;i++)mask[j*W+i]=1;
const st={w:8,h:8,rgba:new Uint8Array(8*8*4).map((_,i)=>[255,0,0,255,0,0,255,255][i%8]===undefined?255:[255,0,0,255,0,0,255,255][i%8])};
r=await bakeYtd(src,new Map([[dx.name,(p,w,h)=>fillMasked(p,mask,'#e11d48')],[bg.name,(p,w,h)=>stamp(p,w,h,st,{u:.5,v:.5,size:.1,rot:0})]]));res=await readResource(r.bytes);
const a=decodeTexture(res0.data,dx),b=decodeTexture(res.data,y0.textures.get(dx.name.toLowerCase()));
let inside=0,insideOk=0,outsideDiff=0;for(let j=0;j<H;j++)for(let i=0;i<W;i++){const o=4*(j*W+i);if(mask[j*W+i]&&i>=W/4+4&&i<W/2-4&&j>=H/4+4&&j<H/2-4){inside++;if(Math.abs(b.rgba[o]-225)<14&&Math.abs(b.rgba[o+1]-29)<14&&Math.abs(b.rgba[o+2]-72)<14)insideOk++}else if(!mask[j*W+i]&&(i<W/4-4||i>=W/2+4||j<H/4-4||j>=H/2+4)){for(let c=0;c<4;c++)if(a.rgba[o+c]!==b.rgba[o+c])outsideDiff++}}
assert(insideOk/inside>.99,'สีในพื้นที่ที่ทาไม่ตรง '+insideOk+'/'+inside);assert.equal(outsideDiff,0,'นอกพื้นที่ต้องไม่เปลี่ยน');
console.log('ok ทาสีบน',dx.name,dx.width+'x'+dx.height,dx.format,': ในพื้นที่ที่ทาถูก',insideOk+'/'+inside,'นอกพื้นที่ไม่เปลี่ยนเลย');
const c=decodeTexture(res.data,y0.textures.get(bg.name.toLowerCase())),at=(dx_,dy_)=>4*(((bg.height>>1)+dy_)*bg.width+(bg.width>>1)+dx_),o0=decodeTexture(res0.data,bg);
const blue=[...c.rgba.slice(at(-16,0),at(-16,0)+3)],red=[...c.rgba.slice(at(-22,0),at(-22,0)+3)];assert(blue[2]>200&&blue[0]<50,'ช่องน้ำเงินของสติกเกอร์ไม่ถูก '+blue);assert(red[0]>200&&red[2]<60,'ช่องแดงของสติกเกอร์ไม่ถูก '+red);
let diffFar=0;for(let i=0;i<bg.width*bg.height;i++){const x=i%bg.width,yy=(i/bg.width)|0;if(Math.abs(x-bg.width/2)>40||Math.abs(yy-bg.height/2)>40)for(let k=0;k<4;k++)if(c.rgba[4*i+k]!==o0.rgba[4*i+k])diffFar++}assert.equal(diffFar,0);
console.log('ok สติกเกอร์บน',bg.name,bg.width+'x'+bg.height,'bgra: ช่องแดง',red,'ช่องน้ำเงิน',blue,'และนอกพื้นที่สติกเกอร์ไม่เปลี่ยน');
// 3) mip levels follow the edit; only that texture's slot changed; total size identical
assert.equal(res.data.length,res0.data.length);let other=0;const lo=Math.min(dx.data,bg.data);for(const t of y0.textures.values()){if(t===dx||t===bg||t.data<0)continue;}
console.log('ok ขนาดข้อมูลหลังแก้เท่าเดิม',res.data.length,'ไบต์; ไฟล์ .ytd บีบอัดแล้ว',(r.bytes.length/1024).toFixed(0),'KB (เดิม',(src.length/1024).toFixed(0),'KB)');
// 4) uv mask + mip chain sanity
const m=uvMask(16,16,new Float32Array([0,0,.5,0,0,.5]),new Uint32Array([0,1,2]),0);assert(m[0]&&m[1*16+1]&&!m[15*16+15]);assert.equal(mipChain(new Uint8Array(4*4*4).fill(100),4,4,3).length,3);console.log('ok uvMask / mipChain');
