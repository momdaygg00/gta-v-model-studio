/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// GTA SA (.dff) geometry -> GTA V vehicle .yft, built INSIDE a donor vehicle .yft (skeleton, physics, shader group, page layout stay untouched).
// The donor's old vertex/index buffers are zeroed (dead space); the new buffers are appended to the graphics (physical) segment in uniform pages
// (no buffer crosses a page) and the graphics page flags + PagesInfo are recomputed. Shader clones reuse free virtual space inside the old buffers.
import {readResource,deflateRaw} from './rpf.js';
import {ctxOf,looksLikeDrawable,findDrawables,joaat} from './yft.js';
import {transformPoint} from './rw.js';
import {buildYtd,txdToYtdTextures,bgraLevels,mipCount} from './ytdwrite.js';
const TYPE_SIZE={0:0,1:4,2:4,3:8,4:4,5:8,6:12,7:16,8:4,9:4,10:4};
const SEM=['position','blendWeights','blendIndices','normal','colour0','colour1','uv0','uv1','uv2','uv3','uv4','uv5','uv6','uv7','tangent','binormal'];
const hex2=n=>n.toString(16).padStart(2,'0');
// ---------------------------------------------------------------- 1) SA model -> groups of triangles per texture / colour
export function prepareSa(dff,txd,{skip=/_(dam|vlo)$/i}={}){
 const byName=new Map();for(const t of txd)byName.set(t.name.toLowerCase(),t);const groups=new Map(),notes={skippedAtomics:0,missing:new Set(),tinted:0,materials:0};
 for(const a of dff.atomics){const g=dff.geometries[a.geometry],f=dff.frames[a.frame];if(!g||!f||!g.positions)continue;if(skip.test((f.name||'').trim())){notes.skippedAtomics++;continue}
  const w=f.world,byMat=new Map();for(let i=0;i<g.tri.length;i+=4){let b=byMat.get(g.tri[i+3]);if(!b)byMat.set(g.tri[i+3],b=[]);b.push(g.tri[i],g.tri[i+1],g.tri[i+2])}
  for(const [mi,tris] of byMat){const mat=g.materials[mi]||{color:[200,200,200,255],texture:null},tl=(mat.texture||'').toLowerCase();notes.materials++;let key,tex=null,color=null;
   if(tl&&byName.has(tl)){tex=byName.get(tl).name;key='t:'+tl;if(!(mat.color[0]>=250&&mat.color[1]>=250&&mat.color[2]>=250))notes.tinted++}
   else{if(tl)notes.missing.add(mat.texture);const c=tl&&mat.color[0]>=250&&mat.color[1]>=250&&mat.color[2]>=250?[176,176,176]:mat.color.slice(0,3);color=c;key='c:'+c.map(hex2).join('');tex='mc_'+c.map(hex2).join('')}
   let grp=groups.get(key);if(!grp)groups.set(key,grp={key,tex,color,solid:color!==null,parts:[]});
   const map=new Int32Array(g.vertexCount).fill(-1),used=[];for(const v of tris)if(map[v]<0){map[v]=used.length;used.push(v)}
   const m=used.length,pos=new Float32Array(3*m),nor=new Float32Array(3*m),uv=new Float32Array(2*m);
   for(let k=0;k<m;k++){const v=used[k],p=transformPoint(w,g.positions[3*v],g.positions[3*v+1],g.positions[3*v+2]);pos[3*k]=p[0];pos[3*k+1]=p[1];pos[3*k+2]=p[2];
    if(g.normals){const x=g.normals[3*v],y=g.normals[3*v+1],z=g.normals[3*v+2];nor[3*k]=x*w.r[0]+y*w.r[3]+z*w.r[6];nor[3*k+1]=x*w.r[1]+y*w.r[4]+z*w.r[7];nor[3*k+2]=x*w.r[2]+y*w.r[5]+z*w.r[8]}
    if(g.uvs&&!grp.solid){uv[2*k]=g.uvs[2*v];uv[2*k+1]=g.uvs[2*v+1]}}
   grp.parts.push({pos,nor,uv,idx:Uint32Array.from(tris,v=>map[v]),hasNormals:!!g.normals})}}
 return{groups:[...groups.values()],notes}}
// ---------------------------------------------------------------- 2) merge / weld / split into <=65535-vertex chunks
function bboxOf(groups){const mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];for(const g of groups)for(const p of g.parts)for(let i=0;i<p.pos.length;i+=3)for(let k=0;k<3;k++){const v=p.pos[i+k];if(v<mn[k])mn[k]=v;if(v>mx[k])mx[k]=v}return{min:mn,max:mx}}
export const countVertices=groups=>groups.reduce((s,g)=>s+g.parts.reduce((a,p)=>a+p.pos.length/3,0),0);
function weldGroup(grp,R,bb){ // R=0: plain concatenation. R>0: vertices in the same grid cell (R cells per axis) with similar uv are merged
 const out={pos:[],nor:[],uv:[],cnt:[],idx:[]};let base=0;const key=new Map(),ext=[0,1,2].map(k=>Math.max(bb.max[k]-bb.min[k],1e-6)/Math.max(R,1));
 for(const p of grp.parts){const m=p.pos.length/3,remap=new Int32Array(m);
  for(let v=0;v<m;v++){let id;if(R>0){const ix=Math.min(R-1,Math.floor((p.pos[3*v]-bb.min[0])/ext[0])),iy=Math.min(R-1,Math.floor((p.pos[3*v+1]-bb.min[1])/ext[1])),iz=Math.min(R-1,Math.floor((p.pos[3*v+2]-bb.min[2])/ext[2]));
    const qu=grp.solid?0:(Math.floor(p.uv[2*v]*32)&127),qv=grp.solid?0:(Math.floor(p.uv[2*v+1]*32)&127),k=(((ix*2048+iy)*2048+iz)*128+qu)*128+qv;id=key.get(k);
    if(id===undefined){id=out.cnt.length;key.set(k,id);out.cnt.push(0);out.pos.push(0,0,0);out.nor.push(0,0,0);out.uv.push(0,0)}}
   else{id=out.cnt.length;out.cnt.push(0);out.pos.push(0,0,0);out.nor.push(0,0,0);out.uv.push(0,0)}
   out.pos[3*id]+=p.pos[3*v];out.pos[3*id+1]+=p.pos[3*v+1];out.pos[3*id+2]+=p.pos[3*v+2];out.nor[3*id]+=p.nor[3*v];out.nor[3*id+1]+=p.nor[3*v+1];out.nor[3*id+2]+=p.nor[3*v+2];out.uv[2*id]+=p.uv[2*v];out.uv[2*id+1]+=p.uv[2*v+1];out.cnt[id]++;remap[v]=id}
  for(let i=0;i<p.idx.length;i+=3){const a=remap[p.idx[i]],b=remap[p.idx[i+1]],c=remap[p.idx[i+2]];if(a===b||b===c||a===c)continue;out.idx.push(a,b,c)}}
 const n=out.cnt.length;for(let i=0;i<n;i++){const c=out.cnt[i];out.pos[3*i]/=c;out.pos[3*i+1]/=c;out.pos[3*i+2]/=c;out.uv[2*i]/=c;out.uv[2*i+1]/=c;
  let x=out.nor[3*i],y=out.nor[3*i+1],z=out.nor[3*i+2];const l=Math.hypot(x,y,z)||1;out.nor[3*i]=x/l;out.nor[3*i+1]=y/l;out.nor[3*i+2]=z/l}
 return out}
function splitChunks(grp,mesh,maxV=65535){const chunks=[];let cur=null;const flush=()=>{if(cur&&cur.idx.length)chunks.push(finish(cur,grp));cur=null};
 const fresh=()=>({map:new Map(),pos:[],nor:[],uv:[],idx:[]});
 for(let i=0;i<mesh.idx.length;i+=3){if(!cur)cur=fresh();const tri=[mesh.idx[i],mesh.idx[i+1],mesh.idx[i+2]];let add=0;for(const v of tri)if(!cur.map.has(v))add++;
  if(cur.pos.length/3+add>maxV){flush();cur=fresh()}
  for(const v of tri){let id=cur.map.get(v);if(id===undefined){id=cur.pos.length/3;cur.map.set(v,id);cur.pos.push(mesh.pos[3*v],mesh.pos[3*v+1],mesh.pos[3*v+2]);cur.nor.push(mesh.nor[3*v],mesh.nor[3*v+1],mesh.nor[3*v+2]);cur.uv.push(mesh.uv[2*v],mesh.uv[2*v+1])}cur.idx.push(id)}}
 flush();return chunks}
function finish(c,grp){const n=c.pos.length/3,pos=Float32Array.from(c.pos),nor=Float32Array.from(c.nor),uv=Float32Array.from(c.uv),idx=Uint16Array.from(c.idx);
 // tangents from uv derivatives
 const tan=new Float32Array(n*3);for(let i=0;i<idx.length;i+=3){const a=idx[i],b=idx[i+1],d=idx[i+2];const e1=[0,1,2].map(k=>pos[3*b+k]-pos[3*a+k]),e2=[0,1,2].map(k=>pos[3*d+k]-pos[3*a+k]);
  const du1=uv[2*b]-uv[2*a],dv1=uv[2*b+1]-uv[2*a+1],du2=uv[2*d]-uv[2*a],dv2=uv[2*d+1]-uv[2*a+1],den=du1*dv2-du2*dv1;if(!isFinite(den)||Math.abs(den)<1e-12)continue;const r=1/den;
  for(let k=0;k<3;k++){const t=(e1[k]*dv2-e2[k]*dv1)*r;tan[3*a+k]+=t;tan[3*b+k]+=t;tan[3*d+k]+=t}}
 for(let v=0;v<n;v++){let tx=tan[3*v],ty=tan[3*v+1],tz=tan[3*v+2];const nx=nor[3*v],ny=nor[3*v+1],nz=nor[3*v+2],dp=tx*nx+ty*ny+tz*nz;tx-=nx*dp;ty-=ny*dp;tz-=nz*dp;let l=Math.hypot(tx,ty,tz);
  if(!(l>1e-8)){const ax=Math.abs(nx)<.9?[1,0,0]:[0,1,0];tx=ax[1]*nz-ax[2]*ny;ty=ax[2]*nx-ax[0]*nz;tz=ax[0]*ny-ax[1]*nx;l=Math.hypot(tx,ty,tz)||1}tan[3*v]=tx/l;tan[3*v+1]=ty/l;tan[3*v+2]=tz/l}
 const mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];for(let i=0;i<pos.length;i+=3)for(let k=0;k<3;k++){if(pos[i+k]<mn[k])mn[k]=pos[i+k];if(pos[i+k]>mx[k])mx[k]=pos[i+k]}
 return{tex:grp.tex,solid:grp.solid,n,pos,nor,uv,tan,idx,min:mn,max:mx}}
export function makeChunks(groups,R=0){const bb=bboxOf(groups),chunks=[];for(const g of groups)chunks.push(...splitChunks(g,weldGroup(g,R,bb)));return chunks}
// pick the finest weld resolution whose vertex count fits `target` (R=0 means no welding needed)
export function chooseWeld(groups,target){const total=countVertices(groups);if(total<=target)return 0;const bb=bboxOf(groups);
 const count=R=>{let c=0;const ext=[0,1,2].map(k=>Math.max(bb.max[k]-bb.min[k],1e-6)/R);for(const g of groups){const s=new Set();for(const p of g.parts){for(let v=0;v<p.pos.length/3;v++){const ix=Math.min(R-1,Math.floor((p.pos[3*v]-bb.min[0])/ext[0])),iy=Math.min(R-1,Math.floor((p.pos[3*v+1]-bb.min[1])/ext[1])),iz=Math.min(R-1,Math.floor((p.pos[3*v+2]-bb.min[2])/ext[2]));
   s.add((((ix*2048+iy)*2048+iz)*128+(g.solid?0:(Math.floor(p.uv[2*v]*32)&127)))*128+(g.solid?0:(Math.floor(p.uv[2*v+1]*32)&127)))}}c+=s.size}return c};
 let lo=8,hi=2047,best=-1;while(lo<=hi){const mid=(lo+hi)>>1;if(count(mid)<=target){best=mid;lo=mid+1}else hi=mid-1}return best}
// ---------------------------------------------------------------- 3) write into the donor yft
function layoutOf(c,info,stride){const flags=c.u32(info),tlo=c.u32(info+8),thi=c.u32(info+12);let at=0;const L={};for(let s=0;s<16;s++)if(flags>>s&1){const t=(s<8?tlo>>(4*s):thi>>(4*(s-8)))&15;L[SEM[s]]={off:at,type:t};at+=TYPE_SIZE[t]}return{L,total:at,ok:at===stride}}
function toHalf(f){const b=new DataView(new ArrayBuffer(4));b.setFloat32(0,f);const x=b.getUint32(0),s=(x>>16)&0x8000;let e=((x>>23)&255)-127+15,m=x&0x7FFFFF;if(e<=0)return s;if(e>=31)return s|0x7C00;return s|(e<<10)|(m>>13)}
function encodeVertices(ch,layout,stride){const out=new Uint8Array(ch.n*stride),dv=new DataView(out.buffer),L=layout.L;
 for(let v=0;v<ch.n;v++){const o=v*stride,f3=(off,a,b,c)=>{dv.setFloat32(o+off,a,true);dv.setFloat32(o+off+4,b,true);dv.setFloat32(o+off+8,c,true)};
  if(L.position)f3(L.position.off,ch.pos[3*v],ch.pos[3*v+1],ch.pos[3*v+2]);if(L.position?.type===7)dv.setFloat32(o+L.position.off+12,1,true);
  if(L.blendWeights){out[o+L.blendWeights.off+2]=255}
  if(L.normal)f3(L.normal.off,ch.nor[3*v],ch.nor[3*v+1],ch.nor[3*v+2]);
  if(L.colour0)out.fill(255,o+L.colour0.off,o+L.colour0.off+4);if(L.colour1)out.fill(255,o+L.colour1.off,o+L.colour1.off+4);
  if(L.uv0){if(L.uv0.type===5){dv.setFloat32(o+L.uv0.off,ch.uv[2*v],true);dv.setFloat32(o+L.uv0.off+4,ch.uv[2*v+1],true)}else if(L.uv0.type===1){dv.setUint16(o+L.uv0.off,toHalf(ch.uv[2*v]),true);dv.setUint16(o+L.uv0.off+2,toHalf(ch.uv[2*v+1]),true)}}
  if(L.tangent?.type===7){const q=L.tangent.off;dv.setFloat32(o+q,ch.tan[3*v],true);dv.setFloat32(o+q+4,ch.tan[3*v+1],true);dv.setFloat32(o+q+8,ch.tan[3*v+2],true);dv.setFloat32(o+q+12,1,true)}}
 return out}
function facing(pos,nor,idx){let pos_=0,tot=0;for(let i=0;i<idx.length&&tot<4000;i+=3){const a=idx[i],b=idx[i+1],c=idx[i+2];const e1=[0,1,2].map(k=>pos[3*b+k]-pos[3*a+k]),e2=[0,1,2].map(k=>pos[3*c+k]-pos[3*a+k]);
  const n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],vn=[0,1,2].map(k=>nor[3*a+k]+nor[3*b+k]+nor[3*c+k]),d=n[0]*vn[0]+n[1]*vn[1]+n[2]*vn[2];if(Math.abs(d)>1e-12){tot++;if(d>0)pos_++}}return tot?pos_/tot:.5}
const VEH_MESH=joaat('vehicle_mesh'),DIFFUSE=joaat('diffusesampler');
export function capacityOf(c,slots){const iv=[];for(const s of slots){iv.push([s.vdata,s.vdata+s.vcount*s.stride],[s.idata,s.idata+s.icount*2])}return mergeIv(iv)}
function mergeIv(iv){iv.sort((a,b)=>a[0]-b[0]);const out=[];for(const r of iv){if(out.length&&r[0]<=out[out.length-1][1])out[out.length-1][1]=Math.max(out[out.length-1][1],r[1]);else out.push([r[0],r[1]])}return out}
export async function writeYft(baseBytes,chunks,{log=()=>{}}={}){
 const res=await readResource(baseBytes),d=res.data,c=ctxOf(res),sysSize=res.systemSize;const frag=c.ptr(0x30);let dr,isFrag=false;
 if(looksLikeDrawable(c,frag)){dr=frag;isFrag=true}else if(looksLikeDrawable(c,0))dr=0;else{const f=findDrawables(c);if(!f.length)throw new Error('ไม่พบโมเดลในรถฐาน');dr=f[0]}
 const lp=c.ptr(dr+0x50);if(lp<0)throw new Error('รถฐานไม่มี LOD high');const arr=c.ptr(lp),mcount=c.u16(lp+8),mp=c.ptr(arr),ga=c.ptr(mp+8),gc=c.u16(mp+0x10),smp=c.ptr(mp+0x20),bnd=c.ptr(mp+0x18);
 if(ga<0||smp<0||bnd<0)throw new Error('โครงสร้างรถฐานไม่ครบ (geometry/shader mapping/bounds)');
 const slots=[];for(let g=0;g<gc;g++){const gp=c.ptr(ga+8*g),vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);slots.push({gp,vb,ib,stride:c.u16(vb+8),vcount:c.u32(vb+0x18),vdata:c.ptr(vb+0x10),idata:c.ptr(ib+0x10),icount:c.u32(ib+8),shader:c.u16(smp+2*g),info:c.ptr(vb+0x30)})}
 if(chunks.length>slots.length)throw new Error(`รถฐานมีช่องเรขาคณิต ${slots.length} ช่อง แต่โมเดล SA ต้องใช้ ${chunks.length} ช่อง — เลือกรถฐานที่มีชิ้นส่วนมากกว่านี้`);
 // other models of the same LOD (if any) are hidden
 for(let m=1;m<mcount;m++){const mp2=c.ptr(arr+8*m),ga2=c.ptr(mp2+8),gc2=c.u16(mp2+0x10);for(let g=0;g<gc2;g++){const gp=c.ptr(ga2+8*g),ib=c.ptr(gp+0x38),ic=c.u32(ib+8),id=c.ptr(ib+0x10);if(id>=0)d.fill(0,id,id+2*ic)}}
 // donor shader (vehicle_mesh with most slots) and its declaration
 const sg=c.ptr(dr+0x10),sa=c.ptr(sg+0x10),sc=c.u16(sg+0x18);if(sg<0||sa<0||!sc)throw new Error('รถฐานไม่มีกลุ่มวัสดุ (shader group)');
 const nameHash=i=>c.u32(c.ptr(sa+8*i)+8),count=new Map();for(const s of slots)count.set(s.shader,(count.get(s.shader)||0)+1);
 let donor=-1,best=-1;for(const [si,n] of count)if(nameHash(si)===VEH_MESH&&n>best){best=n;donor=si}
 if(donor<0)for(const [si,n] of count)if(n>best){best=n;donor=si}
 const donorSlot=slots.find(s=>s.shader===donor),layout=layoutOf(c,donorSlot.info,donorSlot.stride);
 if(!layout.ok||!layout.L.position||layout.L.position.type!==6||!layout.L.normal||layout.L.normal.type!==6||!layout.L.uv0)throw new Error('รูปแบบจุดยอดของรถฐานไม่รองรับ (ต้องมี position/normal เป็น float3 และ uv0)');
 const dsh=c.ptr(sa+8*donor),dpp=c.ptr(dsh),dn=c.d[dsh+0x10],dpsz=c.u16(dsh+0x14);let diffuseIdx=-1;for(let k=0;k<dn;k++)if(c.d[dpp+16*k]===0&&c.u32(dpp+dpsz+4*k)===DIFFUSE)diffuseIdx=k;
 if(diffuseIdx<0)throw new Error('วัสดุต้นแบบของรถฐานไม่มี DiffuseSampler');
 const oldTexbase=c.ptr(dpp+16*diffuseIdx+8);if(oldTexbase<0)throw new Error('DiffuseSampler ของวัสดุต้นแบบไม่มีพื้นผิว');
 // donor winding (read before the old buffers are zeroed)
 const dg=slots[0],dl=layoutOf(c,dg.info,dg.stride);let bp=[],bn=[],bi=[];
 if(dl.ok&&dl.L.normal){const n=Math.min(dg.vcount,6000);for(let v=0;v<n;v++){const o=dg.vdata+v*dg.stride;bp.push(c.f32(o),c.f32(o+4),c.f32(o+8));bn.push(c.f32(o+dl.L.normal.off),c.f32(o+dl.L.normal.off+4),c.f32(o+dl.L.normal.off+8))}
  for(let i=0;i<dg.icount;i+=3){const a=c.u16(dg.idata+2*i),b=c.u16(dg.idata+2*i+2),e=c.u16(dg.idata+2*i+4);if(a<n&&b<n&&e<n)bi.push(a,b,e)}}
 const baseFace=facing(bp,bn,bi);let saFace=0,sn=0;for(const ch of chunks.slice(0,6)){saFace+=facing(ch.pos,ch.nor,ch.idx);sn++}saFace/=Math.max(sn,1);const flip=(baseFace>.5)!==(saFace>.5);
 if(flip)for(const ch of chunks)for(let i=0;i<ch.idx.length;i+=3){const t=ch.idx[i+1];ch.idx[i+1]=ch.idx[i+2];ch.idx[i+2]=t}
 // zero every old geometry buffer (they become dead space); free virtual (system) space is reused for the cloned shaders
 const all=capacityOf(c,slots),free=all.filter(([x,y])=>y<=sysSize).map(r=>r.slice()),cap=free.reduce((t,r)=>t+r[1]-r[0],0);for(const [x,y] of all)d.fill(0,x,y);
 const alloc=(size,align=16)=>{for(let i=0;i<free.length;i++){const [x,y]=free[i];const o=(x+align-1)&~(align-1);if(o+size<=y){const parts=[];if(o>x)parts.push([x,o]);if(o+size<y)parts.push([o+size,y]);free.splice(i,1,...parts);return o}}return -1};
 const V=o=>o<sysSize?0x50000000+o:0x60000000+(o-sysSize);
 // ---- shaders: one clone of the donor per distinct texture
 const texNames=[...new Set(chunks.map(ch=>ch.tex))],cloneIdx=new Map(),newPtrs=[];
 const W32=(o,v)=>{d[o]=v&255;d[o+1]=(v>>>8)&255;d[o+2]=(v>>>16)&255;d[o+3]=(v>>>24)&255},W64=(o,v)=>{W32(o,v);W32(o+4,0)};const WF=(o,v)=>{new DataView(d.buffer,d.byteOffset+o,4).setFloat32(0,v,true)};
 const encN=new TextEncoder(),blockLen=dpsz+4*dn,noSpace=()=>Object.assign(new Error('รถฐานมีพื้นที่ว่างในส่วน system ไม่พอสำหรับสร้างวัสดุใหม่ ('+texNames.length+' วัสดุ) — ลองใช้รถฐานอื่น เช่น รถจากแพ็กที่สร้างด้วย OpenIV/CodeWalker'),{code:'NO_VIRT_SPACE'});
 for(const name of texNames){const nb=encN.encode(name),tbSize=Math.max(0x80,Math.ceil((0x60+nb.length+1)/16)*16),tb=alloc(tbSize),pb=alloc(blockLen),sh=alloc(0x30);if(tb<0||pb<0||sh<0)throw noSpace();
  d.copyWithin(tb,oldTexbase,oldTexbase+0x80);d.fill(0,tb+0x60,tb+tbSize);d.set(nb,tb+0x60);W64(tb+0x28,V(tb+0x60));
  d.copyWithin(pb,dpp,dpp+blockLen);for(let k=0;k<dn;k++){const dp=c.ptr(dpp+16*k+8);if(k===diffuseIdx)W64(pb+16*k+8,V(tb));else if(dp>=dpp&&dp<dpp+dpsz)W64(pb+16*k+8,V(pb+(dp-dpp)))}
  d.copyWithin(sh,dsh,dsh+0x30);W64(sh,V(pb));cloneIdx.set(name,sc+newPtrs.length);newPtrs.push(sh)}
 const na=alloc(8*(sc+newPtrs.length));if(na<0)throw noSpace();
 for(let i=0;i<sc;i++)W64(na+8*i,V(c.ptr(sa+8*i)));newPtrs.forEach((p,i)=>W64(na+8*(sc+i),V(p)));W64(sg+0x10,V(na));const nsh=sc+newPtrs.length;d[sg+0x18]=nsh&255;d[sg+0x19]=nsh>>8;d[sg+0x1A]=nsh&255;d[sg+0x1B]=nsh>>8;
 // ---- new vertex/index buffers go into the graphics (physical) segment, appended after whatever the donor already has there
 const bufs=chunks.map(ch=>({v:encodeVertices(ch,layout,layout.total),i:(()=>{const b=new Uint8Array(ch.idx.length*2);for(let k=0;k<ch.idx.length;k++){b[2*k]=ch.idx[k]&255;b[2*k+1]=ch.idx[k]>>8}return b})()}));
 const al=x=>Math.ceil(x/16)*16,maxLen=Math.max(...bufs.flatMap(b=>[al(b.v.length),al(b.i.length)])),oldG=res.graphicsSize;let ss=0,P,offs,gEnd,pages;
 for(;;){P=0x2000*2**ss;if(P>=maxLen){let g=al(oldG);offs=[];for(const b of bufs){const row=[];for(const len of [al(b.v.length),al(b.i.length)]){if(g%P+len>P)g=Math.ceil(g/P)*P;row.push(g);g+=len}offs.push(row)}gEnd=g;pages=Math.ceil(gEnd/P);if(pages<=127)break}if(++ss>15)throw new Error('ข้อมูลเรขาคณิตใหญ่เกินไปสำหรับ 1 ไฟล์')}
 const gSize=pages*P,mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];
 for(let i=0;i<slots.length;i++){const s=slots[i],ch=chunks[i];if(!ch)continue;const [vo,io]=offs[i].map(g=>sysSize+g);
  const gp=s.gp,vb=s.vb,ib=s.ib;W32(gp+0x58,ch.idx.length);W32(gp+0x5C,ch.idx.length/3);d[gp+0x60]=ch.n&255;d[gp+0x61]=ch.n>>8;d[gp+0x70]=layout.total&255;d[gp+0x71]=layout.total>>8;W64(gp+0x78,V(vo));
  d[vb+8]=layout.total&255;d[vb+9]=layout.total>>8;W64(vb+0x10,V(vo));W32(vb+0x18,ch.n);W64(vb+0x20,V(vo));W64(vb+0x30,V(donorSlot.info));W32(ib+8,ch.idx.length);W64(ib+0x10,V(io));
  d[smp+2*i]=cloneIdx.get(ch.tex)&255;d[smp+2*i+1]=cloneIdx.get(ch.tex)>>8;
  for(let k=0;k<3;k++){if(ch.min[k]<mn[k])mn[k]=ch.min[k];if(ch.max[k]>mx[k])mx[k]=ch.max[k]}
  const e=bnd+0x20*(i+1);for(let k=0;k<3;k++){WF(e+4*k,ch.min[k]);WF(e+16+4*k,ch.max[k])}WF(e+12,ch.min[0]);WF(e+28,ch.max[0])}
 const cx=(mn[0]+mx[0])/2,cy=(mn[1]+mx[1])/2,cz=(mn[2]+mx[2])/2;
 for(let i=chunks.length;i<slots.length;i++){const e=bnd+0x20*(i+1);for(let k=0;k<3;k++){WF(e+4*k,[cx,cy,cz][k]);WF(e+16+4*k,[cx,cy,cz][k])}WF(e+12,cx);WF(e+28,cx)}
 for(let k=0;k<3;k++){WF(bnd+4*k,mn[k]);WF(bnd+16+4*k,mx[k])}WF(bnd+12,1);WF(bnd+28,1);
 const radius=Math.hypot(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2])/2;
 for(let k=0;k<3;k++){WF(dr+0x30+4*k,mn[k]);WF(dr+0x40+4*k,mx[k]);WF(dr+0x20+4*k,[cx,cy,cz][k])}WF(dr+0x2C,radius);
 if(isFrag){for(let k=0;k<3;k++)WF(0x20+4*k,[cx,cy,cz][k]);WF(0x2C,radius)}
 const pi=c.ptr(0x08);if(pi>=0)d[pi+9]=pages; // PagesInfo: graphics page count
 const out0=new Uint8Array(sysSize+gSize);out0.set(d.subarray(0,sysSize+oldG));bufs.forEach((b,i)=>{out0.set(b.v,sysSize+offs[i][0]);out0.set(b.i,sysSize+offs[i][1])});
 const comp=await deflateRaw(out0),out=new Uint8Array(16+comp.length);out.set(baseBytes.subarray(0,16));const gf=(((res.gfxFlags>>>28)<<28)+pages*131072+ss)>>>0;new DataView(out.buffer).setUint32(12,gf,true);out.set(comp,16);
 return{bytes:out,stats:{slots:slots.length,used:chunks.length,vertices:chunks.reduce((t,x)=>t+x.n,0),triangles:chunks.reduce((t,x)=>t+x.idx.length/3,0),shaders:texNames.length,compressed:out.length,freeVirtual:cap,graphicsBytes:gSize,graphicsPages:pages,pageSize:P,flipped:flip,donorShader:donor,bbox:{min:mn,max:mx}},texNames}}
// fit the model into the donor: weld vertices only as much as needed, retry when space or the 16 MB RPF limit is exceeded
export async function convertToYft(baseBytes,groups,{onProgress=()=>{},limit=0xFFFFFE-4096}={}){
 const total=countVertices(groups);let target=Math.min(total,330000),lastErr=null;
 for(let attempt=0;attempt<8;attempt++){const R=chooseWeld(groups,target);if(R<0)throw new Error('ลดจำนวนจุดยอดไม่ได้พอ');onProgress(`สร้างโมเดล (ครั้งที่ ${attempt+1}${R?', รวมจุดยอดให้เหลือประมาณ '+target.toLocaleString():''})…`);
  const chunks=makeChunks(groups,R),used=chunks.reduce((t,x)=>t+x.n,0),r=await writeYft(baseBytes,chunks);
  if(r.bytes.length>limit){target=Math.floor(used*Math.min(.9,limit/r.bytes.length*.95));lastErr=new Error('ไฟล์ .yft ใหญ่เกิน 16 MB ที่ RPF รับได้');continue}
  r.stats.originalVertices=total;r.stats.weldResolution=R;r.chunks=chunks;return r}
 throw lastErr||new Error('แปลงไม่สำเร็จ')}
// .ytd for the converted vehicle: used SA textures + 4x4 solid-colour textures (mc_RRGGBB) for untextured / missing materials
export async function buildSaYtd(txd,texNames){const want=new Set(texNames.map(n=>n.toLowerCase())),list=txdToYtdTextures(txd.filter(t=>want.has(t.name.toLowerCase())));
 for(const n of texNames){const m=/^mc_([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(n);if(!m)continue;const rgba=new Uint8Array(64);for(let i=0;i<16;i++){rgba[4*i]=parseInt(m[1],16);rgba[4*i+1]=parseInt(m[2],16);rgba[4*i+2]=parseInt(m[3],16);rgba[4*i+3]=255}
  list.push({name:n,width:4,height:4,format:'bgra',levels:bgraLevels(rgba,4,4,mipCount(4,4))})}
 return buildYtd(list)}
