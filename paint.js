/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// Texture editing for GTA V textures: UV masks, flat paint, stickers and writing the result back INTO THE SAME TEXTURE SLOT
// (same size/format/mip layout). Only blocks/pixels that changed are re-encoded, everything else keeps its original bytes.
import {readResource,deflateRaw} from './rpf.js';
import {parseYtd,decodeTexture} from './ytd.js';
const BS={dxt1:8,dxt3:16,dxt5:16};
export function mipChain(rgba,w,h,levels){const out=[{w,h,rgba}];for(let l=1;l<levels;l++){const p=out[l-1],nw=Math.max(1,p.w>>1),nh=Math.max(1,p.h>>1),n=new Uint8Array(nw*nh*4);
 for(let y=0;y<nh;y++)for(let x=0;x<nw;x++){const x0=Math.min(2*x,p.w-1),x1=Math.min(2*x+1,p.w-1),y0=Math.min(2*y,p.h-1),y1=Math.min(2*y+1,p.h-1);
  for(let c=0;c<4;c++)n[4*(y*nw+x)+c]=(p.rgba[4*(y0*p.w+x0)+c]+p.rgba[4*(y0*p.w+x1)+c]+p.rgba[4*(y1*p.w+x0)+c]+p.rgba[4*(y1*p.w+x1)+c]+2)>>2}
 out.push({w:nw,h:nh,rgba:n})}return out}
// ---- masks: which texels does a part actually sample (its UV triangles, +1px) ----
export function uvMask(w,h,uvs,idx,grow=1){const m=new Uint8Array(w*h),mod=(a,n)=>((a%n)+n)%n;
 for(let t=0;t+2<idx.length;t+=3){const i=[idx[t],idx[t+1],idx[t+2]];if(i[0]===i[1]&&i[1]===i[2])continue;let u=[0,0,0],v=[0,0,0];for(let k=0;k<3;k++){u[k]=uvs[2*i[k]];v[k]=uvs[2*i[k]+1]}
  if(!u.every(Number.isFinite)||!v.every(Number.isFinite))continue;const ou=Math.floor((u[0]+u[1]+u[2])/3),ov=Math.floor((v[0]+v[1]+v[2])/3);const X=u.map(a=>(a-ou)*w),Y=v.map(a=>(a-ov)*h);
  const den=(Y[1]-Y[2])*(X[0]-X[2])+(X[2]-X[1])*(Y[0]-Y[2]);if(Math.abs(den)<1e-9){ // degenerate in UV: mark its pixels
   for(let k=0;k<3;k++)m[mod(Math.floor(Y[k]+oy(ov,h)),h)*w+mod(Math.floor(X[k]+oy(ou,w)),w)]=1;continue}
  const x0=Math.floor(Math.min(...X)-.5),x1=Math.ceil(Math.max(...X)+.5),y0=Math.floor(Math.min(...Y)-.5),y1=Math.ceil(Math.max(...Y)+.5);if((x1-x0)>w*2||(y1-y0)>h*2)continue;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const px=x+.5,py=y+.5,a=((Y[1]-Y[2])*(px-X[2])+(X[2]-X[1])*(py-Y[2]))/den,b=((Y[2]-Y[0])*(px-X[2])+(X[0]-X[2])*(py-Y[2]))/den,c=1-a-b,e=-0.02;
   if(a>=e&&b>=e&&c>=e)m[mod(y+ov*h,h)*w+mod(x+ou*w,w)]=1}}
 if(grow>0){const g=new Uint8Array(m);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x])for(let dy=-grow;dy<=grow;dy++)for(let dx=-grow;dx<=grow;dx++)g[mod(y+dy,h)*w+mod(x+dx,w)]=1;return g}return m}
const oy=(o,n)=>o*n;
export function fillMasked(rgba,mask,hex){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);for(let i=0;i<mask.length;i++)if(mask[i]){rgba[4*i]=r;rgba[4*i+1]=g;rgba[4*i+2]=b;rgba[4*i+3]=255}}
// sticker {w,h,rgba}; place {u,v,size(fraction of texture width),rot(deg)}; only masked texels are changed
export function stamp(rgba,w,h,st,place,mask=null){ // place: {u,v,size(width as a fraction of the texture),rot,sx,sy} — sx/sy stretch the picture (1 = keep its shape)
 const sxm=place.sx||1,sym=place.sy||1,tw=Math.max(1,place.size*w)*sxm,th=Math.max(1,place.size*w*st.h/st.w)*sym,scx=tw/st.w,scy=th/st.h,cx=place.u*w,cy=place.v*h,rad=(place.rot||0)*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad);
 const R=Math.ceil(Math.hypot(tw,th)/2)+1,n=Math.max(1,Math.min(4,Math.ceil(Math.max(1/scx,1/scy)-1e-6))); // picture bigger than its place: average n×n taps per pixel (no jagged edges / aliasing)
 for(let y=Math.floor(cy-R);y<=Math.ceil(cy+R);y++)for(let x=Math.floor(cx-R);x<=Math.ceil(cx+R);x++){const tx=((x%w)+w)%w,ty=((y%h)+h)%h,o=4*(ty*w+tx);if(mask&&!mask[ty*w+tx])continue;
  let ar=0,ag=0,ab=0,aa=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const dx=x+(i+.5)/n-cx,dy=y+(j+.5)/n-cy,lx=(dx*cs+dy*sn)/scx+st.w/2,ly=(-dx*sn+dy*cs)/scy+st.h/2;if(lx<0||ly<0||lx>=st.w||ly>=st.h)continue;
   const fx=Math.max(0,lx-.5),fy=Math.max(0,ly-.5),x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(st.w-1,x0+1),y1=Math.min(st.h-1,y0+1),ax=fx-x0,ay=fy-y0,s=(xx,yy,c)=>st.rgba[4*(yy*st.w+xx)+c];
   const smp=c=>(s(x0,y0,c)*(1-ax)+s(x1,y0,c)*ax)*(1-ay)+(s(x0,y1,c)*(1-ax)+s(x1,y1,c)*ax)*ay,a=smp(3)/255;if(a<=0)continue;ar+=smp(0)*a;ag+=smp(1)*a;ab+=smp(2)*a;aa+=a}
  if(aa<=0)continue;const A=aa/(n*n),col=[ar/aa,ag/aa,ab/aa];for(let c=0;c<3;c++)rgba[o+c]=Math.round(col[c]*A+rgba[o+c]*(1-A));rgba[o+3]=255}}
// ---- block encoders ----
const q5=v=>Math.min(31,Math.max(0,Math.round(v*31/255))),q6=v=>Math.min(63,Math.max(0,Math.round(v*63/255))),x5=v=>Math.round(v*255/31),x6=v=>Math.round(v*255/63);
// DXT colour block: endpoints from the principal axis of the 16 pixels, then 3 rounds of least-squares refinement of the endpoints for the chosen indices
// (the old min/max box + inset blurred gradients and made stripes / thin lines around decals). Opaque 4-colour mode only.
const _w=[1,2/3,1/3,0];
function colorBlock(px,out,o){let mr=0,mg=0,mb=0;for(let i=0;i<16;i++){mr+=px[4*i];mg+=px[4*i+1];mb+=px[4*i+2]}mr/=16;mg/=16;mb/=16;
 let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0,flat=true;for(let i=0;i<16;i++){const r=px[4*i]-mr,g=px[4*i+1]-mg,b=px[4*i+2]-mb;xx+=r*r;xy+=r*g;xz+=r*b;yy+=g*g;yz+=g*b;zz+=b*b;if(r||g||b)flat=false}
 const pack=(r,g,b)=>(q5(r)<<11)|(q6(g)<<5)|q5(b),ex=e=>[x5(e>>11),x6((e>>5)&63),x5(e&31)];
 if(flat){const e=pack(mr,mg,mb);out[o]=e&255;out[o+1]=e>>8;out[o+2]=e&255;out[o+3]=e>>8;out[o+4]=out[o+5]=out[o+6]=out[o+7]=0;return}
 let vx=xx+xy+xz||1,vy=xy+yy+yz||1,vz=xz+yz+zz||1;for(let k=0;k<6;k++){const nx=xx*vx+xy*vy+xz*vz,ny=xy*vx+yy*vy+yz*vz,nz=xz*vx+yz*vy+zz*vz,l=Math.hypot(nx,ny,nz)||1;vx=nx/l;vy=ny/l;vz=nz/l}
 let lo=1e9,hi=-1e9;for(let i=0;i<16;i++){const t=(px[4*i]-mr)*vx+(px[4*i+1]-mg)*vy+(px[4*i+2]-mb)*vz;if(t<lo)lo=t;if(t>hi)hi=t}
 const cl=v=>v<0?0:v>255?255:v;let c0=[cl(mr+vx*hi),cl(mg+vy*hi),cl(mb+vz*hi)],c1=[cl(mr+vx*lo),cl(mg+vy*lo),cl(mb+vz*lo)];
 let bestErr=Infinity,bE0=0,bE1=0,bBits=0;
 for(let round=0;round<4;round++){let e0=pack(c0[0],c0[1],c0[2]),e1=pack(c1[0],c1[1],c1[2]);if(e0<e1){const t=e0;e0=e1;e1=t}
  if(e0===e1){if(round===0){bE0=e0;bE1=e1;bBits=0;bestErr=Infinity}break}
  const A=ex(e0),B=ex(e1),P=[A,B,[0,0,0],[0,0,0]];for(let c=0;c<3;c++){P[2][c]=Math.floor((2*A[c]+B[c])/3);P[3][c]=Math.floor((A[c]+2*B[c])/3)}
  let bits=0,err=0;const idx=new Array(16);for(let i=0;i<16;i++){const r=px[4*i],g=px[4*i+1],b=px[4*i+2];let best=0,bd=1e9;for(let k=0;k<4;k++){const d=(r-P[k][0])**2+(g-P[k][1])**2+(b-P[k][2])**2;if(d<bd){bd=d;best=k}}bits|=best<<(2*i);err+=bd;idx[i]=best}
  if(err<bestErr){bestErr=err;bE0=e0;bE1=e1;bBits=bits}else if(round>0)break;if(err===0)break;
  // least squares: pixel ≈ a*C0 + (1-a)*C1 with a from the chosen index
  let aa=0,bb=0,ab=0;const ar=[0,0,0],br=[0,0,0];for(let i=0;i<16;i++){const k=idx[i],a=_w[k],b=1-a;aa+=a*a;bb+=b*b;ab+=a*b;for(let c=0;c<3;c++){ar[c]+=a*px[4*i+c];br[c]+=b*px[4*i+c]}}
  const det=aa*bb-ab*ab;if(Math.abs(det)<1e-6)break;const n0=[0,0,0],n1=[0,0,0];for(let c=0;c<3;c++){n0[c]=cl((ar[c]*bb-br[c]*ab)/det);n1[c]=cl((br[c]*aa-ar[c]*ab)/det)}c0=n0;c1=n1}
 out[o]=bE0&255;out[o+1]=bE0>>8;out[o+2]=bE1&255;out[o+3]=bE1>>8;out[o+4]=bBits&255;out[o+5]=(bBits>>8)&255;out[o+6]=(bBits>>16)&255;out[o+7]=(bBits>>>24)&255}
function alpha5(px,out,o){let mn=255,mx=0;for(let i=0;i<16;i++){const a=px[4*i+3];mn=Math.min(mn,a);mx=Math.max(mx,a)}const a0=mx,a1=mn,lut=[a0,a1];if(a0>a1)for(let i=1;i<7;i++)lut.push(((7-i)*a0+i*a1)/7|0);else{for(let i=1;i<5;i++)lut.push(((5-i)*a0+i*a1)/5|0);lut.push(0,255)}
 out[o]=a0;out[o+1]=a1;let lo=0,hi=0;for(let i=0;i<16;i++){let best=0,bd=1e9;for(let k=0;k<8;k++){const d=Math.abs(px[4*i+3]-lut[k]);if(d<bd){bd=d;best=k}}if(i<8)lo|=best<<(3*i);else hi|=best<<(3*(i-8))}
 out[o+2]=lo&255;out[o+3]=(lo>>8)&255;out[o+4]=(lo>>16)&255;out[o+5]=hi&255;out[o+6]=(hi>>8)&255;out[o+7]=(hi>>16)&255}
function encodeBlock(fmt,px,out,o){if(fmt==='dxt1')colorBlock(px,out,o);else if(fmt==='dxt5'){alpha5(px,out,o);colorBlock(px,out,o+8)}else{for(let i=0;i<8;i++)out[o+i]=((px[8*i+3]>>4)&15)|((px[8*i+7]>>4)<<4);colorBlock(px,out,o+8)}}
const blockPx=(rgba,w,h,bx,by)=>{const px=new Uint8Array(64);for(let j=0;j<4;j++)for(let i=0;i<4;i++){const x=Math.min(w-1,bx*4+i),y=Math.min(h-1,by*4+j);px.set(rgba.subarray(4*(y*w+x),4*(y*w+x)+4),4*(j*4+i))}return px};
function writeLevel(fmt,d,off,L,ref){const {w,h,rgba}=L;let n=0;
 if(fmt==='bgra'){for(let i=0;i<w*h;i++){let ch=false;for(let c=0;c<4;c++)if(rgba[4*i+c]!==ref.rgba[4*i+c])ch=true;if(ch){d[off+4*i]=rgba[4*i+2];d[off+4*i+1]=rgba[4*i+1];d[off+4*i+2]=rgba[4*i];d[off+4*i+3]=rgba[4*i+3];n++}}return n}
 if(fmt==='a8'){for(let i=0;i<w*h;i++)if(rgba[4*i]!==ref.rgba[4*i]){d[off+i]=rgba[4*i];n++}return n}
 const bw=Math.max(1,(w+3)>>2),bh=Math.max(1,(h+3)>>2),bs=BS[fmt];
 for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){let ch=false;for(let j=0;j<4&&!ch;j++)for(let i=0;i<4&&!ch;i++){const x=bx*4+i,y=by*4+j;if(x>=w||y>=h)continue;const o=4*(y*w+x);for(let c=0;c<4;c++)if(rgba[o+c]!==ref.rgba[o+c]){ch=true;break}}
  if(ch){encodeBlock(fmt,blockPx(rgba,w,h,bx,by),d,off+(by*bw+bx)*bs);n++}}return n}
const lvlSize=(f,w,h)=>f==='bgra'?w*h*4:f==='a8'?w*h:Math.max(1,(w+3)>>2)*Math.max(1,(h+3)>>2)*BS[f];
// edits: Map(textureNameLower -> fn(rgba,w,h))  — fn modifies the level-0 RGBA in place. Returns new standalone .ytd bytes (+ report).
export async function bakeYtd(bytes,edits){const res=await readResource(bytes),y=parseYtd(res),rep=[];
 for(const [name,fn] of edits){const t=y.textures.get(String(name).toLowerCase());if(!t){rep.push({name,skipped:'ไม่พบพื้นผิวในไฟล์ .ytd'});continue}
  if(!['bgra','a8','dxt1','dxt3','dxt5'].includes(t.format)){rep.push({name,skipped:'รูปแบบ '+t.format+' ยังไม่รองรับการเขียนกลับ'});continue}
  const dec=decodeTexture(res.data,t);if(!dec){rep.push({name,skipped:'ถอดรหัสไม่ได้'});continue}
  const edited=new Uint8Array(dec.rgba);fn(edited,dec.width,dec.height);const lv=Math.max(1,t.levels),A=mipChain(dec.rgba,dec.width,dec.height,lv),B=mipChain(edited,dec.width,dec.height,lv);let off=t.data,ch=0;
  for(let l=0;l<lv;l++){if(off+lvlSize(t.format,A[l].w,A[l].h)>res.data.length)break;ch+=writeLevel(t.format,res.data,off,B[l],A[l]);off+=lvlSize(t.format,A[l].w,A[l].h)}
  rep.push({name,changed:ch})}
 const comp=await deflateRaw(res.data);if(comp.length+16>0xFFFFFE)throw new Error('.ytd หลังบีบอัดใหญ่เกิน 16 MB — ยังเขียนลง RPF ไม่ได้');
 const out=new Uint8Array(16+comp.length);out.set(bytes.subarray(0,16));out.set(comp,16);return{bytes:out,report:rep}}

// ---- encoding whole textures (used when a picture / uncompressed texture has to become a game texture) ----
export const hasAlpha=rgba=>{for(let i=3;i<rgba.length;i+=4)if(rgba[i]<250)return true;return false};
// RGBA -> [level0, level1, ...] as DXT blocks (fmt 'dxt1' | 'dxt5'), box-filter mip chain
export function encodeLevels(rgba,w,h,fmt,levelCount){const chain=mipChain(rgba,w,h,levelCount),out=[],bs=BS[fmt];
 for(const L of chain){const bw=Math.max(1,(L.w+3)>>2),bh=Math.max(1,(L.h+3)>>2),d=new Uint8Array(bw*bh*bs);for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++)encodeBlock(fmt,blockPx(L.rgba,L.w,L.h,bx,by),d,(by*bw+bx)*bs);out.push(d)}return out}
