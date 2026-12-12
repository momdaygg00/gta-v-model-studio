/* Momday — texture manager: list / export / replace / make solid / add textures of a .ytd in place, and find which texture names the models ask for */
import {readResource,deflateRaw} from './rpf.js';
import {parseYtd,decodeTexture} from './ytd.js';
import {ctxOf,looksLikeDrawable,findDrawables,joaat} from './yft.js';
import {FMT,BS,bgraLevels,mipCount} from './ytdwrite.js';
import {mipChain,encodeLevels,hasAlpha} from './paint.js';
import {resizeRgba,texBytes,shrinkTexture} from './texconv.js';
const dec=new TextDecoder(),enc=new TextEncoder(),al4k=n=>Math.ceil(n/4096)*4096;
function slotsOf(res){const d=res.data,dv=new DataView(d.buffer,d.byteOffset,d.length),n=dv.getUint16(0x38,true),parr=dv.getUint32(0x30,true)-0x50000000,harr=dv.getUint32(0x20,true)-0x50000000,out=[];
 for(let i=0;i<n;i++){const so=dv.getUint32(parr+8*i,true)-0x50000000,np=dv.getUint32(so+0x28,true)-0x50000000;let e=np;while(d[e])e++;
  out.push({so,np,nl:e-np+1,name:dec.decode(d.subarray(np,e)),al:(dv.getUint32(so+0x40,true)&0x0fffffff)-1,dp:dv.getUint32(so+0x70,true)-0x60000000,w:dv.getUint16(so+0x50,true),h:dv.getUint16(so+0x52,true),fmt:dv.getUint32(so+0x58,true),lv:dv.getUint32(so+0x5C,true)>>8})}
 return{d,dv,parr,harr,slots:out}}
const fmtName=f=>Object.entries(FMT).find(([,v])=>v===f)?.[0]||('0x'+f.toString(16));
export async function listTextures(ytdBytes){const res=await readResource(ytdBytes),{slots}=slotsOf(res);return slots.map(s=>({name:s.name,width:s.w,height:s.h,format:fmtName(s.fmt),levels:s.lv,capacity:s.al}))}
export async function textureRgba(ytdBytes,name){const res=await readResource(ytdBytes),y=parseYtd(res),t=y.textures.get(String(name).toLowerCase());if(!t)return null;return decodeTexture(res.data,t)}
// every texture name the shaders of a .yft/.ydr ask for (lower case)
export async function yftTextureNames(yftBytes){const res=await readResource(yftBytes),c=ctxOf(res),out=new Set();let list;try{const f=c.ptr(0x30);list=looksLikeDrawable(c,f)?[f]:looksLikeDrawable(c,0)?[0]:findDrawables(c)}catch{list=[]}
 for(const dr of list){try{const sg=c.ptr(dr+0x10);if(sg<0)continue;const sa=c.ptr(sg+0x10),sc=c.u16(sg+0x18);for(let i=0;i<sc;i++){const sh=c.ptr(sa+8*i),pp=c.ptr(sh),dn=c.d[sh+0x10];for(let k=0;k<dn;k++)if(c.d[pp+16*k]===0){const dp=c.ptr(pp+16*k+8);if(dp<0)continue;const np=c.ptr(dp+0x28);if(np<0)continue;let e=np;while(c.d[e])e++;const nm=dec.decode(c.d.subarray(np,e)).toLowerCase();if(nm)out.add(nm)}}}catch{}}return out}
// build a game texture for a picture so that it fits `capacity` bytes; keeps the replaced texture's size when `size` is given
function fitPicture(name,img,{size=null,format=null,capacity=Infinity,maxDim=1024,levels=0}={}){let {w,h,rgba}=img;if(size){rgba=resizeRgba(rgba,w,h,size[0],size[1]);w=size[0];h=size[1]}
 let fmt=format&&format!=='bgra'?format:(hasAlpha(rgba)?'dxt5':'dxt1');const lc=levels?Math.min(levels,mipCount(w,h)):mipCount(w,h),make=f=>({name,width:w,height:h,format:f,levels:f==='bgra'?bgraLevels(rgba,w,h,lc):encodeLevels(rgba,w,h,f,lc)});
 let t=make(fmt);if(al4k(texBytes(t))>capacity&&fmt==='dxt5'){t=make('dxt1')}
 return shrinkTexture(t,{maxDim,maxBytes:capacity})}
function writeSlot(S,s,t){const {d,dv}=S,sys=S.sys;if(al4k(texBytes(t))>s.al)throw new Error('รูปใหญ่เกินช่องของพื้นผิว “'+s.name+'”');
 d.fill(0,sys+s.dp,sys+s.dp+s.al);let o=sys+s.dp;for(const l of t.levels){d.set(l,o);o+=l.length}
 dv.setUint32(s.so+0x40,(0x20000001+al4k(texBytes(t)))>>>0,true);dv.setUint16(s.so+0x50,t.width,true);dv.setUint16(s.so+0x52,t.height,true);dv.setUint16(s.so+0x54,1,true);
 dv.setUint16(s.so+0x56,t.format==='bgra'?t.width*4:t.format==='a8'?t.width:Math.max(1,(t.width+3)>>2)*BS[t.format]/4,true);dv.setUint32(s.so+0x58,FMT[t.format],true);dv.setUint32(s.so+0x5C,t.levels.length<<8,true)}
async function finish(ytdBytes,S){const comp=await deflateRaw(S.d),out=new Uint8Array(16+comp.length);out.set(ytdBytes.subarray(0,16));out.set(comp,16);if(out.length>0xFFFFFE)throw new Error('.ytd ใหญ่เกิน 16 MB');return out}
async function open(ytdBytes){const res=await readResource(ytdBytes),S=slotsOf(res);S.d=new Uint8Array(res.data);S.dv=new DataView(S.d.buffer);S.sys=res.systemSize;S.res=res;return S}
const resort=S=>{const order=S.slots.map(s=>({s,h:joaat(s.name)})).sort((a,b)=>a.h-b.h||(a.s.name<b.s.name?-1:1));order.forEach((x,i)=>{S.dv.setUint32(S.parr+8*i,0x50000000+x.s.so,true);S.dv.setUint32(S.parr+8*i+4,0,true);S.dv.setUint32(S.harr+4*i,x.h,true)})};
// replace the picture of an existing texture (same name, same size unless it does not fit)
export async function replaceTexture(ytdBytes,name,img){const S=await open(ytdBytes),s=S.slots.find(x=>x.name.toLowerCase()===String(name).toLowerCase());if(!s)throw new Error('ไม่พบพื้นผิว '+name);
 const t=fitPicture(s.name,img,{size:[s.w,s.h],format:fmtName(s.fmt),capacity:s.al,maxDim:Infinity,levels:s.lv});writeSlot(S,s,t);return{bytes:await finish(ytdBytes,S),width:t.width,height:t.height,format:t.format}}
// "remove" a texture: the slot becomes a plain colour (the shaders still find the name, so nothing breaks)
export async function solidTexture(ytdBytes,name,hex='#ffffff'){const S=await open(ytdBytes),s=S.slots.find(x=>x.name.toLowerCase()===String(name).toLowerCase());if(!s)throw new Error('ไม่พบพื้นผิว '+name);
 const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16),rgba=new Uint8Array(64);for(let i=0;i<16;i++){rgba.set([r,g,b,255],4*i)}
 writeSlot(S,s,{name:s.name,width:4,height:4,format:'dxt1',levels:encodeLevels(rgba,4,4,'dxt1',1)});return{bytes:await finish(ytdBytes,S)}}
// add a texture under `name` (a name some model asks for but the .ytd does not have): takes a slot nobody uses (`usedNames` = lower-case names the models reference)
export async function addTexture(ytdBytes,name,img,usedNames=new Set()){const S=await open(ytdBytes),low=String(name).toLowerCase();if(S.slots.some(x=>x.name.toLowerCase()===low))return replaceTexture(ytdBytes,name,img);
 const t0=fitPicture(name,img,{capacity:Infinity}),need=al4k(texBytes(t0)),free=S.slots.filter(s=>!usedNames.has(s.name.toLowerCase())&&s.al>=4096).sort((a,b)=>a.al-b.al);
 let pick=free.find(s=>s.al>=need);let t=t0;if(!pick){pick=free[free.length-1];if(!pick)throw new Error('ไม่มีช่องว่างใน .ytd สำหรับพื้นผิวใหม่');t=fitPicture(name,img,{capacity:pick.al})}
 let pool=Math.ceil(Math.max(...S.slots.map(s=>s.np+s.nl))/16)*16;const nb=enc.encode(name);if(pool+nb.length+1>S.sys)throw new Error('พื้นที่ชื่อพื้นผิวใน .ytd เต็ม');S.d.fill(0,pool,pool+nb.length+1);S.d.set(nb,pool);
 S.dv.setUint32(pick.so+0x28,0x50000000+pool,true);pick.name=String(name);pick.np=pool;pick.nl=nb.length+1;writeSlot(S,pick,t);resort(S);return{bytes:await finish(ytdBytes,S),width:t.width,height:t.height,format:t.format,tookSlot:pick.al}}
