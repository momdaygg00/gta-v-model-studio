/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// Builds a brand-new GTA V (legacy, RSC7 v13) texture dictionary (.ytd). Field formulas were checked against all 51 textures of a real .ytd.
import {joaat} from './yft.js';
import {deflateRaw} from './rpf.js';
export const FMT={dxt1:0x31545844,dxt3:0x33545844,dxt5:0x35545844,bgra:0x15,a8:0x1c};export const BS={dxt1:8,dxt3:16,dxt5:16};
export const levelBytes=(f,w,h)=>f==='bgra'?w*h*4:f==='a8'?w*h:Math.max(1,(w+3)>>2)*Math.max(1,(h+3)>>2)*BS[f];
export const mipCount=(w,h)=>{let n=1;while(Math.max(1,w>>n)>=4&&Math.max(1,h>>n)>=4)n++;return n};
export function bgraLevels(rgba,w,h,count){const out=[];let cur=rgba,cw=w,ch=h;
 for(let l=0;l<count;l++){const b=new Uint8Array(cw*ch*4);for(let i=0;i<cw*ch;i++){b[4*i]=cur[4*i+2];b[4*i+1]=cur[4*i+1];b[4*i+2]=cur[4*i];b[4*i+3]=cur[4*i+3]}out.push(b);
  if(l+1<count){const nw=Math.max(1,cw>>1),nh=Math.max(1,ch>>1),n=new Uint8Array(nw*nh*4);for(let y=0;y<nh;y++)for(let x=0;x<nw;x++){const x0=Math.min(2*x,cw-1),x1=Math.min(2*x+1,cw-1),y0=Math.min(2*y,ch-1),y1=Math.min(2*y+1,ch-1);
    for(let c=0;c<4;c++)n[(y*nw+x)*4+c]=(cur[(y0*cw+x0)*4+c]+cur[(y0*cw+x1)*4+c]+cur[(y1*cw+x0)*4+c]+cur[(y1*cw+x1)*4+c]+2)>>2}cur=n;cw=nw;ch=nh}}return out}
// textures parsed from a .txd (rw.js parseTxd) -> inputs for buildYtd. DXT data is copied as-is (same layout in GTA V); other formats become BGRA with generated mips.
export function txdToYtdTextures(txd){return txd.map(t=>{const w=t.width,h=t.height;
 if(t.format&&t.levels&&t.levels.length){const ok=[];for(let l=0;l<t.levels.length;l++){if(t.levels[l].length===levelBytes(t.format,Math.max(1,w>>l),Math.max(1,h>>l)))ok.push(t.levels[l]);else break}if(ok.length)return{name:t.name,width:w,height:h,format:t.format,levels:ok}}
 return{name:t.name,width:w,height:h,format:'bgra',levels:bgraLevels(t.rgba,w,h,mipCount(w,h))}})}
export async function buildYtd(textures){
 const list=textures.map(t=>({...t,name:String(t.name).replace(/[^\x20-\x7E]/g,'_')})).sort((a,b)=>joaat(a.name)-joaat(b.name)||(a.name<b.name?-1:1)),n=list.length;
 if(!n)throw new Error('ไม่มีพื้นผิวให้แปลง');for(let i=1;i<n;i++)if(list[i].name.toLowerCase()===list[i-1].name.toLowerCase())throw new Error('ชื่อพื้นผิวซ้ำกัน: '+list[i].name);
 const A=x=>(x+15)&~15,enc=new TextEncoder(),ptrArr=0x40,hashArr=A(ptrArr+8*n),pagesInfo=A(hashArr+4*n),structs=A(pagesInfo+0x10);let nameOff=structs+0x90*n;const nameAt=list.map(t=>{const o=nameOff;nameOff+=enc.encode(t.name).length+1;return o});
 const sysPages=Math.max(1,Math.ceil(nameOff/8192));if(sysPages>127)throw new Error('รายการพื้นผิวมากเกินไป');
 const sizes=list.map(t=>{let s=0;for(const l of t.levels)s+=l.length;return{raw:s,al:Math.ceil(s/4096)*4096}}),maxAl=Math.max(...sizes.map(s=>s.al));
 let ss=0;while(0x2000*2**ss<maxAl)ss++;let P,offs,gfxPages;
 for(;;){P=0x2000*2**ss;let cur=0;offs=[];for(const s of sizes){if(cur%P+s.al>P)cur=Math.ceil(cur/P)*P;offs.push(cur);cur+=s.al}gfxPages=Math.ceil(cur/P);if(gfxPages<=127||ss>=15)break;ss++}
 if(gfxPages>127)throw new Error('พื้นผิวรวมใหญ่เกินไปสำหรับไฟล์ .ytd เดียว');
 const sys=new Uint8Array(sysPages*8192),dv=new DataView(sys.buffer),gfx=new Uint8Array(gfxPages*P),V=o=>0x50000000+o;
 dv.setUint32(0,0x650890b2,true);dv.setUint32(8,V(pagesInfo),true);dv.setUint32(0x18,1,true);dv.setUint32(0x20,V(hashArr),true);dv.setUint16(0x28,n,true);dv.setUint16(0x2A,n,true);dv.setUint32(0x30,V(ptrArr),true);dv.setUint16(0x38,n,true);dv.setUint16(0x3A,n,true);
 dv.setUint8(pagesInfo+8,sysPages);dv.setUint8(pagesInfo+9,gfxPages);
 list.forEach((t,i)=>{const so=structs+0x90*i,f=FMT[t.format];if(!f)throw new Error('รูปแบบพื้นผิวไม่รองรับ: '+t.format);
  dv.setUint32(ptrArr+8*i,V(so),true);dv.setUint32(hashArr+4*i,joaat(t.name),true);
  dv.setUint32(so,0xb6f0ee97,true);dv.setUint32(so+0x28,V(nameAt[i]),true);dv.setUint32(so+0x30,0x00800001,true);dv.setUint32(so+0x40,(0x20000001+sizes[i].al)>>>0,true);
  dv.setUint16(so+0x50,t.width,true);dv.setUint16(so+0x52,t.height,true);dv.setUint16(so+0x54,1,true);
  dv.setUint16(so+0x56,t.format==='bgra'?t.width*4:t.format==='a8'?t.width:Math.max(1,(t.width+3)>>2)*BS[t.format]/4,true);dv.setUint32(so+0x58,f,true);dv.setUint32(so+0x5C,t.levels.length<<8,true);dv.setUint32(so+0x70,0x60000000+offs[i],true);
  sys.set(enc.encode(t.name),nameAt[i]);let o=offs[i];for(const l of t.levels){gfx.set(l,o);o+=l.length}});
 const data=new Uint8Array(sys.length+gfx.length);data.set(sys);data.set(gfx,sys.length);const comp=await deflateRaw(data);
 const out=new Uint8Array(16+comp.length),h=new DataView(out.buffer);h.setUint32(0,0x37435352,true);h.setUint32(4,13,true);h.setUint32(8,(sysPages*131072)>>>0,true);h.setUint32(12,(0xD0000000+gfxPages*131072+ss)>>>0,true);out.set(comp,16);
 return{bytes:out,stats:{count:n,systemSize:sys.length,graphicsSize:gfx.length,compressed:out.length,pageSize:P,tooBigForRpf:out.length>0xFFFFFE}}}
