/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// GTA SA (.dff) geometry -> GTA V vehicle .yft, built INSIDE a donor vehicle .yft (skeleton, physics, shader group, page layout stay untouched).
// The donor's old vertex/index buffers are zeroed (dead space); the new buffers are appended to the graphics (physical) segment in uniform pages
// (no buffer crosses a page) and the graphics page flags + PagesInfo are recomputed. Shader clones reuse free virtual space inside the old buffers.
import {readResource,deflateRaw} from './rpf.js';
import {ctxOf,looksLikeDrawable,findDrawables,joaat} from './yft.js';
import {transformPoint} from './rw.js';
import {buildYtd,txdToYtdTextures,bgraLevels,mipCount,FMT,BS} from './ytdwrite.js';
import {rgbaToTexture,shrinkTexture,texBytes,lazyTex,shrinkLazy,bestFitTexture} from './texconv.js';
const TYPE_SIZE={0:0,1:4,2:4,3:8,4:4,5:8,6:12,7:16,8:4,9:4,10:4};
const SEM=['position','blendWeights','blendIndices','normal','colour0','colour1','uv0','uv1','uv2','uv3','uv4','uv5','uv6','uv7','tangent','binormal'];
const hex2=n=>n.toString(16).padStart(2,'0');
// ---------------------------------------------------------------- 1) SA model -> groups of triangles per texture / colour
// which moving part of the donor a SA frame belongs to: wheels spin on the donor's wheel bones, the front forks follow the steering
const TAGBONE={F:'wheel_lf',R:'wheel_lr',lf:'wheel_lf',rf:'wheel_rf',lb:'wheel_lr',lr:'wheel_lr',rb:'wheel_rr',rr:'wheel_rr',K:'forks_l',H:'handlebars',dlf:'door_dside_f',drf:'door_pside_f',dlr:'door_dside_r',drr:'door_pside_r',bon:'bonnet',boo:'boot',bf:'bumper_f',br:'bumper_r'};
const PARTTAG={door_lf:'dlf',door_rf:'drf',door_lr:'dlr',door_lb:'dlr',door_rr:'drr',door_rb:'drr',bonnet:'bon',boot:'boo',bump_front:'bf',bump_rear:'br'}; // SA car dummies -> donor bones (only used when the donor has that bone)
function frameTag(frames,fi){for(let x=fi,guard=0;x>=0&&x<frames.length&&guard<64;x=frames[x].parent,guard++){const nm=(frames[x].name||'').trim().toLowerCase().replace(/_dummy$/,'');
  if(nm==='wheel_front')return'F';if(nm==='wheel_rear')return'R';const m=/^wheel_(lf|rf|lb|rb|lr|rr)$/.exec(nm);if(m)return m[1];if(nm==='forks_front')return'K';if(PARTTAG[nm])return PARTTAG[nm]}return''}
// 'bike' (only front/rear wheel), 'car' (4 wheels) or 'unknown'
export function vehicleKind(groups){const t=new Set(groups.map(g=>g.tag));return['lf','rf','lr','rr','lb','rb'].some(x=>t.has(x))?'car':(t.has('F')||t.has('R'))?'bike':'unknown'}
export const donorKind=bones=>bones?.has('wheel_rf')||bones?.has('wheel_rr')?'car':bones?.has('wheel_lf')?'bike':'unknown';
const dupSig=(g,w)=>{const n=g.positions.length/3;let h=(n*31+g.tri.length)|0;const step=Math.max(1,Math.floor(n/48));for(let i=0;i<n;i+=step){const p=transformPoint(w,g.positions[3*i],g.positions[3*i+1],g.positions[3*i+2]);h=(Math.imul(h,33)+Math.round(p[0]*1000))|0;h=(Math.imul(h,33)+Math.round(p[1]*1000))|0;h=(Math.imul(h,33)+Math.round(p[2]*1000))|0}return n+':'+h};
// parts the game never shows at full detail: very-low / low LOD copies, damaged versions, optional extras, and exact duplicate meshes
export function prepareSa(dff,txd,{skip=/(_(dam|vlo|lo|dam_lo)|_lod\d*|_dam\d*)$|^extra\d/i}={}){
 const byName=new Map();for(const t of txd)byName.set(t.name.toLowerCase(),t);const groups=new Map(),seen=new Set(),notes={skippedAtomics:0,duplicates:0,skippedNames:[],missing:new Set(),tinted:0,materials:0};
 for(const a of dff.atomics){const g=dff.geometries[a.geometry],f=dff.frames[a.frame];if(!g||!f||!g.positions)continue;if(skip.test((f.name||'').trim())){notes.skippedAtomics++;if(notes.skippedNames.length<12)notes.skippedNames.push((f.name||'').trim());continue}
  {const sg=dupSig(g,f.world);if(seen.has(sg)){notes.duplicates++;continue}seen.add(sg)}
  const w=f.world,tag=frameTag(dff.frames,a.frame),byMat=new Map();for(let i=0;i<g.tri.length;i+=4){let b=byMat.get(g.tri[i+3]);if(!b)byMat.set(g.tri[i+3],b=[]);b.push(g.tri[i],g.tri[i+1],g.tri[i+2])}
  for(const [mi,tris] of byMat){const mat=g.materials[mi]||{color:[200,200,200,255],texture:null},tl=(mat.texture||'').toLowerCase();notes.materials++;let key,tex=null,color=null;
   if(tl&&byName.has(tl)){tex=byName.get(tl).name;key='t:'+tl;if(!(mat.color[0]>=250&&mat.color[1]>=250&&mat.color[2]>=250))notes.tinted++}
   else{if(tl)notes.missing.add(mat.texture);const c=tl&&mat.color[0]>=250&&mat.color[1]>=250&&mat.color[2]>=250?[176,176,176]:mat.color.slice(0,3);color=c;key='c:'+c.map(hex2).join('');tex='mc_'+c.map(hex2).join('')}
   if(tag)key+='#'+tag;let grp=groups.get(key);if(!grp)groups.set(key,grp={key,tex,color,solid:color!==null,tag,parts:[]});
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
let UVQ=128; // vertices only merge when their uv lies in the same 1/128 cell: stickers / decals stay sharp (was 1/32 = up to 30 px of smear on a 1024 texture)
function weldGroup(grp,R,bb){ // R=0: plain concatenation. R>0: vertices in the same grid cell (R cells per axis) with similar uv are merged
 const out={pos:[],nor:[],uv:[],cnt:[],idx:[]};let base=0;const key=new Map(),ext=[0,1,2].map(k=>Math.max(bb.max[k]-bb.min[k],1e-6)/Math.max(R,1));
 for(const p of grp.parts){const m=p.pos.length/3,remap=new Int32Array(m);
  for(let v=0;v<m;v++){let id;if(R>0){const ix=Math.min(R-1,Math.floor((p.pos[3*v]-bb.min[0])/ext[0])),iy=Math.min(R-1,Math.floor((p.pos[3*v+1]-bb.min[1])/ext[1])),iz=Math.min(R-1,Math.floor((p.pos[3*v+2]-bb.min[2])/ext[2]));
    const qu=grp.solid?0:(Math.floor(p.uv[2*v]*UVQ)&255),qv=grp.solid?0:(Math.floor(p.uv[2*v+1]*UVQ)&255),k=(((ix*2048+iy)*2048+iz)*256+qu)*256+qv;id=key.get(k);
    if(id===undefined){id=out.cnt.length;key.set(k,id);out.cnt.push(0);out.pos.push(0,0,0);out.nor.push(0,0,0);out.uv.push(0,0)}}
   else{id=out.cnt.length;out.cnt.push(0);out.pos.push(0,0,0);out.nor.push(0,0,0);out.uv.push(0,0)}
   out.pos[3*id]+=p.pos[3*v];out.pos[3*id+1]+=p.pos[3*v+1];out.pos[3*id+2]+=p.pos[3*v+2];out.nor[3*id]+=p.nor[3*v];out.nor[3*id+1]+=p.nor[3*v+1];out.nor[3*id+2]+=p.nor[3*v+2];out.uv[2*id]+=p.uv[2*v];out.uv[2*id+1]+=p.uv[2*v+1];out.cnt[id]++;remap[v]=id}
  for(let i=0;i<p.idx.length;i+=3){const a=remap[p.idx[i]],b=remap[p.idx[i+1]],c=remap[p.idx[i+2]];if(a===b||b===c||a===c)continue;out.idx.push(a,b,c)}}
 const n=out.cnt.length;for(let i=0;i<n;i++){const c=out.cnt[i];out.pos[3*i]/=c;out.pos[3*i+1]/=c;out.pos[3*i+2]/=c;out.uv[2*i]/=c;out.uv[2*i+1]/=c;
  let x=out.nor[3*i],y=out.nor[3*i+1],z=out.nor[3*i+2];const l=Math.hypot(x,y,z)||1;out.nor[3*i]=x/l;out.nor[3*i+1]=y/l;out.nor[3*i+2]=z/l}
 return out}
function splitChunks(grp,mesh,maxV=65535,maxI=1e9){const chunks=[];let cur=null;const flush=()=>{if(cur&&cur.idx.length)chunks.push(finish(cur,grp));cur=null};
 const fresh=()=>({map:new Map(),pos:[],nor:[],uv:[],idx:[]});
 for(let i=0;i<mesh.idx.length;i+=3){if(!cur)cur=fresh();const tri=[mesh.idx[i],mesh.idx[i+1],mesh.idx[i+2]];let add=0;for(const v of tri)if(!cur.map.has(v))add++;
  if(cur.pos.length/3+add>maxV||cur.idx.length+3>maxI){flush();cur=fresh()}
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
 return{tex:grp.tex,solid:grp.solid,tag:grp.tag||'',n,pos,nor,uv,tan,idx,min:mn,max:mx}}
export function makeChunks(groups,R=0,maxV=65535,maxI=1e9){const bb=bboxOf(groups),chunks=[];for(const g of groups)chunks.push(...splitChunks(g,weldGroup(g,R,bb),maxV,maxI));return chunks}
// pick the finest weld resolution whose vertex count fits `target` (R=0 means no welding needed)
export function chooseWeld(groups,target){const total=countVertices(groups);if(total<=target)return 0;const bb=bboxOf(groups);
 const count=R=>{let c=0;const ext=[0,1,2].map(k=>Math.max(bb.max[k]-bb.min[k],1e-6)/R);for(const g of groups){const s=new Set();for(const p of g.parts){for(let v=0;v<p.pos.length/3;v++){const ix=Math.min(R-1,Math.floor((p.pos[3*v]-bb.min[0])/ext[0])),iy=Math.min(R-1,Math.floor((p.pos[3*v+1]-bb.min[1])/ext[1])),iz=Math.min(R-1,Math.floor((p.pos[3*v+2]-bb.min[2])/ext[2]));
   s.add((((ix*2048+iy)*2048+iz)*256+(g.solid?0:(Math.floor(p.uv[2*v]*UVQ)&255)))*256+(g.solid?0:(Math.floor(p.uv[2*v+1]*UVQ)&255)))}}c+=s.size}return c};
 for(const q of [128,48,16,4]){UVQ=q;let lo=8,hi=2047,best=-1;while(lo<=hi){const mid=(lo+hi)>>1;if(count(mid)<=target){best=mid;lo=mid+1}else hi=mid-1}if(best>=0)return best} // finest uv grid that still reaches the target (sharp stickers first, coarser only when the donor has little room)
 UVQ=128;return -1}
// ---------------------------------------------------------------- 3) write into the donor yft
function layoutOf(c,info,stride){const flags=c.u32(info),tlo=c.u32(info+8),thi=c.u32(info+12);let at=0;const L={};for(let s=0;s<16;s++)if(flags>>s&1){const t=(s<8?tlo>>(4*s):thi>>(4*(s-8)))&15;L[SEM[s]]={off:at,type:t};at+=TYPE_SIZE[t]}return{L,total:at,ok:at===stride}}
function toHalf(f){const b=new DataView(new ArrayBuffer(4));b.setFloat32(0,f);const x=b.getUint32(0),s=(x>>16)&0x8000;let e=((x>>23)&255)-127+15,m=x&0x7FFFFF;if(e<=0)return s;if(e>=31)return s|0x7C00;return s|(e<<10)|(m>>13)}
function encodeVertices(ch,layout,stride){const out=new Uint8Array(ch.n*stride),dv=new DataView(out.buffer),L=layout.L;
 for(let v=0;v<ch.n;v++){const o=v*stride,f3=(off,a,b,c)=>{dv.setFloat32(o+off,a,true);dv.setFloat32(o+off+4,b,true);dv.setFloat32(o+off+8,c,true)};
  if(L.position)f3(L.position.off,ch.pos[3*v],ch.pos[3*v+1],ch.pos[3*v+2]);if(L.position?.type===7)dv.setFloat32(o+L.position.off+12,1,true);
  if(L.blendWeights){out[o+L.blendWeights.off+2]=255}if(L.blendIndices&&ch.boneIdx)out[o+L.blendIndices.off+2]=ch.boneIdx;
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
export async function writeYft(baseBytes,chunks,{log=()=>{},mode='full'}={}){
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
 const all=capacityOf(c,slots);let free=all.filter(([x,y])=>y<=sysSize).map(r=>r.slice());
 if(mode==='shadersOnly'){ // diagnostic: keep the donor geometry untouched, put the cloned shaders into big zero gaps outside the geometry buffers
  const inBuf=new Uint8Array(d.length);for(const [x,y] of all)inBuf.fill(1,x,y);free=[];let st=-1;for(let i=0;i<=d.length;i++){const z=i<d.length&&d[i]===0&&!inBuf[i];if(z){if(st<0)st=i}else if(st>=0){if(i-st>=4096)free.push([st,i]);st=-1}}}
 else for(const [x,y] of all)d.fill(0,x,y);
 const cap=free.reduce((t,r)=>t+r[1]-r[0],0);
 const alloc=(size,align=16)=>{for(let i=0;i<free.length;i++){const [x,y]=free[i];const o=(x+align-1)&~(align-1);if(o+size<=y){const parts=[];if(o>x)parts.push([x,o]);if(o+size<y)parts.push([o+size,y]);free.splice(i,1,...parts);return o}}return -1};
 const V=o=>o<sysSize?0x50000000+o:0x60000000+(o-sysSize);
 // ---- shaders: one clone of the donor per distinct texture
 const texNames=[...new Set(chunks.map(ch=>ch.tex))],cloneIdx=new Map(),newPtrs=[];
 const W32=(o,v)=>{d[o]=v&255;d[o+1]=(v>>>8)&255;d[o+2]=(v>>>16)&255;d[o+3]=(v>>>24)&255},W64=(o,v)=>{W32(o,v);W32(o+4,0)};const WF=(o,v)=>{new DataView(d.buffer,d.byteOffset+o,4).setFloat32(0,v,true)};
 const encN=new TextEncoder(),blockLen=dpsz+4*dn,blockFull=Math.ceil(Math.max(blockLen,c.u16(dsh+0x16))/16)*16,noSpace=()=>Object.assign(new Error('รถฐานมีพื้นที่ว่างในส่วน system ไม่พอสำหรับสร้างวัสดุใหม่ ('+texNames.length+' วัสดุ) — ลองใช้รถฐานอื่น เช่น รถจากแพ็กที่สร้างด้วย OpenIV/CodeWalker'),{code:'NO_VIRT_SPACE'});
 const donorName=(()=>{const np=c.ptr(oldTexbase+0x28);let e=np;while(d[e])e++;return new TextDecoder().decode(d.subarray(np,e))})();
 for(const name of (mode==='geomOnly'?[]:texNames)){const nb=encN.encode(mode==='keepNames'?donorName:name),tbSize=Math.max(0x80,Math.ceil((0x60+nb.length+1)/16)*16),tb=alloc(tbSize),pb=alloc(blockFull),sh=alloc(0x30);if(tb<0||pb<0||sh<0)throw noSpace();
  d.copyWithin(tb,oldTexbase,oldTexbase+0x80);d.fill(0,tb+0x60,tb+tbSize);d.set(nb,tb+0x60);W64(tb+0x28,V(tb+0x60));
  d.fill(0,pb,pb+blockFull);d.copyWithin(pb,dpp,dpp+blockLen); // the game reserves ParameterDataSize (> params+hashes) bytes for the block: keep that whole range ours
  for(let k=0;k<dn;k++){const dp=c.ptr(dpp+16*k+8);if(k===diffuseIdx)W64(pb+16*k+8,V(tb));else if(dp>=dpp&&dp<dpp+dpsz)W64(pb+16*k+8,V(pb+(dp-dpp)))
   else if(c.d[dpp+16*k]===0&&dp>=0){ // every other texture slot (normal/spec/...) needs its OWN stub: a stub shared by several shaders gets fixed up twice by the game -> "Invalid fixup ... neither virtual nor physical"
    const np=c.ptr(dp+0x28),rel=np-dp;let len=0;if(np>=0&&rel>0&&rel<0x400)while(d[np+len])len++;const sz=Math.max(0x80,Math.ceil((rel+len+1)/16)*16),ns=alloc(sz);if(ns<0)throw noSpace();
    d.copyWithin(ns,dp,dp+sz);if(np>=0&&rel>0&&rel<0x400)W64(ns+0x28,V(ns+rel));W64(pb+16*k+8,V(ns))}}
  d.copyWithin(sh,dsh,dsh+0x30);W64(sh,V(pb));cloneIdx.set(name,sc+newPtrs.length);newPtrs.push(sh)}
 const nsh=sc+newPtrs.length;if(newPtrs.length){const na=alloc(8*nsh);if(na<0)throw noSpace();
 for(let i=0;i<sc;i++)W64(na+8*i,V(c.ptr(sa+8*i)));newPtrs.forEach((p,i)=>W64(na+8*(sc+i),V(p)));W64(sg+0x10,V(na));d[sg+0x18]=nsh&255;d[sg+0x19]=nsh>>8;d[sg+0x1A]=nsh&255;d[sg+0x1B]=nsh>>8}
 if(mode==='shadersOnly'){const comp=await deflateRaw(d),out=new Uint8Array(16+comp.length);out.set(baseBytes.subarray(0,16));out.set(comp,16);return{bytes:out,stats:{shaders:nsh,mode},texNames}}
 // ---- new vertex/index buffers go into the graphics (physical) segment, appended after whatever the donor already has there
 const realN=chunks.length;
 if(res.graphicsSize===0&&chunks.length<slots.length){ // inline donor: spare slots must not keep pointing at old (now reused) space -> give each a tiny degenerate triangle
  chunks=chunks.slice();const dum=()=>({tex:chunks[0].tex,solid:chunks[0].solid,n:3,pos:new Float32Array(9),nor:Float32Array.from([0,0,1,0,0,1,0,0,1]),uv:new Float32Array(6),tan:Float32Array.from([1,0,0,1,0,0,1,0,0]),idx:new Uint16Array(3),min:[0,0,0],max:[0,0,0],dummy:true});
  while(chunks.length<slots.length)chunks.push(dum())}
 const bufs=chunks.map(ch=>({v:encodeVertices(ch,layout,layout.total),i:(()=>{const b=new Uint8Array(ch.idx.length*2);for(let k=0;k<ch.idx.length;k++){b[2*k]=ch.idx[k]&255;b[2*k+1]=ch.idx[k]>>8}return b})()}));
 const al=x=>Math.ceil(x/16)*16,oldG=res.graphicsSize,inline=oldG===0,BLK=0x40000;let ss=0,P=BLK,offs=[],gEnd=0,pages=0;
 if(inline){ // donor keeps everything in the system segment (OpenIV / runner style): new buffers go into the freed old buffer space, no graphics segment, flags untouched
  const need=bufs.map((b,i)=>({i,vl:al(b.v.length),il:al(b.i.length)}));if(need.some(n=>n.vl>BLK||n.il>BLK))throw Object.assign(new Error('ชิ้นส่วนใหญ่เกินหน้าหน่วยความจำ 256 KB'),{code:'CHUNK_TOO_BIG'});
  const allocB=size=>{for(let k=0;k<free.length;k++){const [x,y]=free[k];let o=(x+15)&~15;if(Math.floor(o/BLK)!==Math.floor((o+size-1)/BLK))o=Math.ceil(o/BLK)*BLK;if(o+size<=y){const parts=[];if(o>x)parts.push([x,o]);if(o+size<y)parts.push([o+size,y]);free.splice(k,1,...parts);return o}}return -1};
  const sorted=need.slice().sort((p,q)=>Math.max(q.vl,q.il)-Math.max(p.vl,p.il));
  for(const n of sorted){const vo=allocB(n.vl),io=allocB(n.il);if(vo<0||io<0)throw Object.assign(new Error('พื้นที่ว่างในรถฐานไม่พอสำหรับโมเดลนี้'),{code:'NO_BUF_SPACE'});offs[n.i]=[vo,io]}}
 else{const maxLen=Math.max(...bufs.flatMap(b=>[al(b.v.length),al(b.i.length)]));
 for(ss=0;;){P=0x2000*2**ss;if(P>=maxLen){let g=al(oldG);offs=[];for(const b of bufs){const row=[];for(const len of [al(b.v.length),al(b.i.length)]){if(g%P+len>P)g=Math.ceil(g/P)*P;row.push(g);g+=len}offs.push(row)}gEnd=g;pages=Math.ceil(gEnd/P);if(pages<=127)break}if(++ss>15)throw new Error('ข้อมูลเรขาคณิตใหญ่เกินไปสำหรับ 1 ไฟล์')}}
 const gSize=inline?0:pages*P,mn=[1e30,1e30,1e30],mx=[-1e30,-1e30,-1e30];
 for(let i=0;i<slots.length;i++){const s=slots[i],ch=chunks[i];if(!ch)continue;const [vo,io]=inline?offs[i]:offs[i].map(g=>sysSize+g);
  const gp=s.gp,vb=s.vb,ib=s.ib;W32(gp+0x58,ch.idx.length);W32(gp+0x5C,ch.idx.length/3);d[gp+0x60]=ch.n&255;d[gp+0x61]=ch.n>>8;d[gp+0x70]=layout.total&255;d[gp+0x71]=layout.total>>8;W64(gp+0x78,V(vo));
  d[vb+8]=layout.total&255;d[vb+9]=layout.total>>8;W64(vb+0x10,V(vo));W32(vb+0x18,ch.n);W64(vb+0x20,V(vo));if(s.info>=0){if(s.info!==donorSlot.info)d.copyWithin(s.info,donorSlot.info,donorSlot.info+16)}else W64(vb+0x30,V(donorSlot.info)); /* every slot keeps ITS OWN 16-byte vertex declaration: the game fixes each object up once, sharing one gives an invalid fixup */W32(ib+8,ch.idx.length);W64(ib+0x10,V(io));
  if(mode!=='geomOnly'){d[smp+2*i]=cloneIdx.get(ch.tex)&255;d[smp+2*i+1]=cloneIdx.get(ch.tex)>>8}
  if(!ch.dummy)for(let k=0;k<3;k++){if(ch.min[k]<mn[k])mn[k]=ch.min[k];if(ch.max[k]>mx[k])mx[k]=ch.max[k]}
  const e=bnd+0x20*(i+1);for(let k=0;k<3;k++){WF(e+4*k,ch.min[k]);WF(e+16+4*k,ch.max[k])}WF(e+12,ch.min[0]);WF(e+28,ch.max[0])}
 const cx=(mn[0]+mx[0])/2,cy=(mn[1]+mx[1])/2,cz=(mn[2]+mx[2])/2;
 for(let i=chunks.length;i<slots.length;i++){const e=bnd+0x20*(i+1);for(let k=0;k<3;k++){WF(e+4*k,[cx,cy,cz][k]);WF(e+16+4*k,[cx,cy,cz][k])}WF(e+12,cx);WF(e+28,cx)}
 for(let k=0;k<3;k++){WF(bnd+4*k,mn[k]);WF(bnd+16+4*k,mx[k])}WF(bnd+12,1);WF(bnd+28,1);
 const radius=Math.hypot(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2])/2;
 for(let k=0;k<3;k++){WF(dr+0x30+4*k,mn[k]);WF(dr+0x40+4*k,mx[k]);WF(dr+0x20+4*k,[cx,cy,cz][k])}WF(dr+0x2C,radius);
 if(isFrag){for(let k=0;k<3;k++)WF(0x20+4*k,[cx,cy,cz][k]);WF(0x2C,radius)}
 const pi=c.ptr(0x08);if(!inline&&pi>=0)d[pi+9]=pages; // PagesInfo: graphics page count
 let out0;if(inline){out0=d;bufs.forEach((b,i)=>{out0.set(b.v,offs[i][0]);out0.set(b.i,offs[i][1])})}else{out0=new Uint8Array(sysSize+gSize);out0.set(d.subarray(0,sysSize+oldG));bufs.forEach((b,i)=>{out0.set(b.v,sysSize+offs[i][0]);out0.set(b.i,sysSize+offs[i][1])})}
 const comp=await deflateRaw(out0),out=new Uint8Array(16+comp.length);out.set(baseBytes.subarray(0,16));if(!inline){const gf=(((res.gfxFlags>>>28)<<28)+pages*131072+ss)>>>0;new DataView(out.buffer).setUint32(12,gf,true)}out.set(comp,16);
 return{bytes:out,stats:{slots:slots.length,used:realN,vertices:chunks.filter(x=>!x.dummy).reduce((t,x)=>t+x.n,0),triangles:chunks.filter(x=>!x.dummy).reduce((t,x)=>t+x.idx.length/3,0),shaders:texNames.length,compressed:out.length,freeVirtual:cap,graphicsBytes:gSize,graphicsPages:pages,pageSize:P,inline,flipped:flip,donorShader:donor,bbox:{min:mn,max:mx}},texNames}}
// what the donor offers: slot count, vertex stride, free buffer bytes, and whether it keeps everything in the system segment
function readSkeleton(c,dr){const out=new Map();try{const sk=c.ptr(dr+0x18);if(sk<0)return out;const bones=c.ptr(sk+0x20),nb=c.u16(sk+0x1a);if(bones<0||!nb||nb>400)return out;const dv=new DataView(c.d.buffer,c.d.byteOffset,c.d.length),f=o=>dv.getFloat32(o,true),W=[];
 const qm=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
 const qr=(q,v)=>{const [x,y,z,w]=q,t=[2*(y*v[2]-z*v[1]),2*(z*v[0]-x*v[2]),2*(x*v[1]-y*v[0])];return[v[0]+w*t[0]+(y*t[2]-z*t[1]),v[1]+w*t[1]+(z*t[0]-x*t[2]),v[2]+w*t[2]+(x*t[1]-y*t[0])]};
 for(let i=0;i<nb;i++){const o=bones+0x50*i,par=dv.getInt16(o+0x32,true),q=[f(o),f(o+4),f(o+8),f(o+12)],t=[f(o+0x10),f(o+0x14),f(o+0x18)];
  if(par<0||par>=i||!W[par])W[i]={q,p:t};else{const P=W[par],r=qr(P.q,t);W[i]={q:qm(P.q,q),p:[P.p[0]+r[0],P.p[1]+r[1],P.p[2]+r[2]]}}
  const np=c.ptr(o+0x38);let nm='';if(np>=0){let e=np;while(c.d[e]&&e-np<48)e++;nm=new TextDecoder().decode(c.d.subarray(np,e))}if(nm&&!out.has(nm))out.set(nm,{idx:i,p:W[i].p})}}catch{}return out}
export async function probeBase(baseBytes){const res=await readResource(baseBytes),c=ctxOf(res),frag=c.ptr(0x30);let dr;if(looksLikeDrawable(c,frag))dr=frag;else if(looksLikeDrawable(c,0))dr=0;else{const f=findDrawables(c);if(!f.length)throw new Error('ไม่พบโมเดลในรถฐาน');dr=f[0]}
 const lp=c.ptr(dr+0x50);if(lp<0)throw new Error('รถฐานไม่มี LOD high');const arr=c.ptr(lp),mp=c.ptr(arr),ga=c.ptr(mp+8),gc=c.u16(mp+0x10),slots=[];
 for(let g=0;g<gc;g++){const gp=c.ptr(ga+8*g),vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);slots.push({stride:c.u16(vb+8),vdata:c.ptr(vb+0x10),vcount:c.u32(vb+0x18),idata:c.ptr(ib+0x10),icount:c.u32(ib+8)})}
 const cap=capacityOf(c,slots.map(s=>({...s}))).filter(([x,y])=>y<=res.systemSize).reduce((t,r)=>t+r[1]-r[0],0),cnt=new Map();for(const s of slots)cnt.set(s.stride,(cnt.get(s.stride)||0)+1);
 const stride=[...cnt].sort((p,q)=>q[1]-p[1])[0][0];return{inline:res.graphicsSize===0,slots:gc,stride,capBytes:cap,bones:readSkeleton(c,dr),kind:donorKind(readSkeleton(c,dr))}}
// fit the model into the donor: weld vertices only as much as needed, retry when space, slots or the 16 MB RPF limit are exceeded
// fit the SA model to the donor: one uniform scale + a pitch about x + a shift (in the y/z plane) so the SA wheel centres land on the donor's wheel bones
export function alignGroups(groups,bones){const box=tags=>{let a=[1e30,1e30,1e30,-1e30,-1e30,-1e30],n=0;for(const g of groups)if(tags.includes(g.tag))for(const p of g.parts)for(let i=0;i<p.pos.length;i+=3){n++;for(let k=0;k<3;k++){if(p.pos[i+k]<a[k])a[k]=p.pos[i+k];if(p.pos[i+k]>a[k+3])a[k+3]=p.pos[i+k]}}return n?[(a[1]+a[4])/2,(a[2]+a[5])/2,(a[5]-a[2])/2]:null};
 const mean=l=>l.length?[l.reduce((t,v)=>t+v[0],0)/l.length,l.reduce((t,v)=>t+v[1],0)/l.length]:null,bone=n=>bones?.get(n)?.p;
 const F=mean([box(['F','lf','rf'])].filter(Boolean)),R=mean([box(['R','lr','rr','lb','rb'])].filter(Boolean)),dF=mean(['wheel_lf','wheel_rf'].map(bone).filter(Boolean).map(p=>[p[1],p[2]])),dR=mean(['wheel_lr','wheel_rr'].map(bone).filter(Boolean).map(p=>[p[1],p[2]]));
 if(!F||!R||!dF||!dR)return{groups,fit:null};const sl=Math.hypot(F[0]-R[0],F[1]-R[1]),dl=Math.hypot(dF[0]-dR[0],dF[1]-dR[1]);if(!(sl>0.2)||!(dl>0.2))return{groups,fit:null};
 const sc=dl/sl,th=Math.atan2(dF[1]-dR[1],dF[0]-dR[0])-Math.atan2(F[1]-R[1],F[0]-R[0]),c=Math.cos(th),sn=Math.sin(th);
 const out=groups.map(g=>({...g,parts:g.parts.map(p=>{const pos=new Float32Array(p.pos.length),nor=new Float32Array(p.nor.length);
  for(let i=0;i<p.pos.length;i+=3){const x=p.pos[i],qy=p.pos[i+1]-F[0],qz=p.pos[i+2]-F[1];pos[i]=sc*x;pos[i+1]=dF[0]+sc*(c*qy-sn*qz);pos[i+2]=dF[1]+sc*(sn*qy+c*qz);
   const ny=p.nor[i+1],nz=p.nor[i+2];nor[i]=p.nor[i];nor[i+1]=c*ny-sn*nz;nor[i+2]=sn*ny+c*nz}return{...p,pos,nor}})}));
 return{groups:out,fit:{scale:sc,pitchDeg:th*180/Math.PI,wheelbaseSA:sl,wheelbaseDonor:dl}}}
// WHEELIE FIX: SA keeps the whole front end (lower fork, wheel guard, handlebars, headlight, cowl) under ONE frame (forks_front) -> all of it was skinned to the donor's
// `forks_l`, the bone that slides DOWN with the front suspension. In a wheelie the suspension is fully extended, so the head (handlebars / headlight / cowl) was dragged down
// with the wheel and left the rider's hands (the grips live on `handlebars`). Triangles of the K groups that lie above the wheel are therefore moved to a new tag H
// (-> donor bone `handlebars`: steers with the bars, does not follow the suspension). The lower fork + fender stay on forks_l. Needs a donor with both bones.
function splitPartByZ(p,zc){const nT=p.idx.length/3,lo=[],hi=[];for(let t=0;t<nT;t++){const a=p.idx[3*t],b=p.idx[3*t+1],c=p.idx[3*t+2];(( p.pos[3*a+2]+p.pos[3*b+2]+p.pos[3*c+2])/3>=zc?hi:lo).push(a,b,c)}
 const sub=tris=>{if(!tris.length)return null;const map=new Map(),pos=[],nor=[],uv=[],idx=[];for(const v of tris){let id=map.get(v);if(id===undefined){id=pos.length/3;map.set(v,id);pos.push(p.pos[3*v],p.pos[3*v+1],p.pos[3*v+2]);nor.push(p.nor[3*v],p.nor[3*v+1],p.nor[3*v+2]);uv.push(p.uv[2*v],p.uv[2*v+1])}idx.push(id)}
  return{...p,pos:Float32Array.from(pos),nor:Float32Array.from(nor),uv:Float32Array.from(uv),idx:Uint32Array.from(idx)}};return{lo:sub(lo),hi:sub(hi)}}
export function splitFrontEnd(groups,bones){const wl=bones?.get('wheel_lf')||bones?.get('wheel_front'),hb=bones?.get('handlebars'),fl=bones?.get('forks_l');
 if(!wl||!hb||!fl||!groups.some(g=>g.tag==='K'))return{groups,split:null};
 // wheel radius: from the front wheel meshes (F / lf / rf groups); fallback 0.30 m
 let zmin=1e30,zmax=-1e30;for(const g of groups)if(g.tag==='F'||g.tag==='lf'||g.tag==='rf')for(const p of g.parts)for(let i=2;i<p.pos.length;i+=3){if(p.pos[i]<zmin)zmin=p.pos[i];if(p.pos[i]>zmax)zmax=p.pos[i]}
 const r=zmax>zmin?(zmax-zmin)/2:0.30,wz=wl.p[2],bz=hb.p[2],zc=Math.min(wz+r*1.25,wz+(bz-wz)*0.6); // above the top of the wheel/fender, below the handlebar
 let up=0,low=0;const out=[];
 for(const g of groups){if(g.tag!=='K'){out.push(g);continue}const lo=[],hi=[];for(const p of g.parts){const s=splitPartByZ(p,zc);if(s.lo){lo.push(s.lo);low+=s.lo.idx.length/3}if(s.hi){hi.push(s.hi);up+=s.hi.idx.length/3}}
  if(lo.length)out.push({...g,key:g.key.replace(/#K$/,'#K'),tag:'K',parts:lo});if(hi.length)out.push({...g,key:g.key.replace(/#K$/,'#H'),tag:'H',parts:hi})}
 return{groups:out,split:{zCut:zc,wheelRadius:r,upperTriangles:up,lowerTriangles:low}}}
export async function convertToYft(baseBytes,groups,{onProgress=()=>{},limit=0xFFFFFE-4096,maxVertices=Infinity,mode='full',align=true}={}){
 let fit=null;const pr=await probeBase(baseBytes);if(align){const a=alignGroups(groups,pr.bones);groups=a.groups;fit=a.fit}let frontSplit=null;{const sp=splitFrontEnd(groups,pr.bones);groups=sp.groups;frontSplit=sp.split}const total=countVertices(groups);let target=Math.min(total,330000),lastErr=null,maxV=65535,maxI=1e9;
 if(pr.inline){maxV=Math.max(256,Math.floor(0x39000/pr.stride));maxI=0x20000-6;target=Math.min(total,Math.floor(pr.capBytes*.72/(pr.stride+14)))}
 target=Math.min(target,maxVertices);
 for(let attempt=0;attempt<30;attempt++){const R=chooseWeld(groups,target);if(R<0)throw new Error('ลดจำนวนจุดยอดไม่ได้พอ');onProgress(`สร้างโมเดล (ครั้งที่ ${attempt+1}${R?', รวมจุดยอดให้เหลือประมาณ '+target.toLocaleString():''})…`);
  const chunks=makeChunks(groups,R,maxV,maxI),used=chunks.reduce((t,x)=>t+x.n,0);for(const ch of chunks){const b=pr.bones.get(TAGBONE[ch.tag]);ch.boneIdx=b?b.idx:0}
  if(chunks.length>pr.slots){target=Math.floor(Math.min(target,used)*Math.min(.93,pr.slots/chunks.length*.95));lastErr=new Error(`รถฐานมีช่อง ${pr.slots} ช่อง แต่โมเดลต้องใช้ ${chunks.length} ช่อง`);continue}
  let r;try{r=await writeYft(baseBytes,chunks,{mode})}catch(e){if(e.code==='NO_BUF_SPACE'){target=Math.floor(Math.min(target,used)*.9);lastErr=e;continue}if(e.code==='CHUNK_TOO_BIG'){maxV=Math.floor(maxV*.8);lastErr=e;continue}throw e}
  if(r.bytes.length>limit){target=Math.floor(Math.min(target,used)*Math.min(.9,limit/r.bytes.length*.95));lastErr=new Error('ไฟล์ .yft ใหญ่เกิน 16 MB ที่ RPF รับได้');continue}
  r.stats.originalVertices=total;r.stats.fit=fit;r.stats.frontSplit=frontSplit;r.stats.boundBones=[...new Set(chunks.map(x=>x.tag).filter(Boolean))].map(t=>t+'→'+TAGBONE[t]).join(' ');r.stats.weldResolution=R;r.stats.uvGrid=UVQ;r.chunks=chunks;return r}
 throw lastErr||new Error('แปลงไม่สำเร็จ')}
// ---- pictures instead of a .txd: they become texture-dictionary entries of the same shape parseTxd gives, so prepareSa / limitTextures / buildSaYtd treat them exactly like a real .txd ----
const normName=s=>String(s).toLowerCase().replace(/\.[a-z0-9]+$/,'').replace(/[^a-z0-9]/g,'');
const lev=(a,b)=>{const m=a.length,n=b.length;let p=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const q=[i];for(let j=1;j<=n;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[n]};
export const imagesToTxd=images=>images.map(im=>({name:im.name,mask:'',width:im.w,height:im.h,depth:32,mips:1,format:null,data:null,levels:[],rgba:im.rgba}));
export function mergeTxd(txd,images){const m=new Map();for(const t of txd)m.set(t.name.toLowerCase(),t);for(const t of imagesToTxd(images))m.set(t.name.toLowerCase(),t);return[...m.values()]}
// automatic: picture ↔ texture name the .dff asks for. 1) same name (ignoring case / extension / punctuation) 2) similar name (one contains the other, or ≤2 typos) 3) the only picture and the only texture left over.
// have = names a .txd already provides (they are not guessed for). Returns the pictures renamed to the texture names plus what stayed unmatched.
export function autoMatchImages(texNames,images,have=new Set()){const need=[...new Set(texNames)],used=new Set(),res=[],byNorm=new Map();images.forEach((im,i)=>{const k=normName(im.name);if(!byNorm.has(k))byNorm.set(k,i)});
 const take=(tn,i,how)=>{used.add(i);res.push({tex:tn,image:images[i],how})},done=tn=>res.some(r=>r.tex===tn);
 for(const tn of need){const i=byNorm.get(normName(tn));if(i!==undefined&&!used.has(i))take(tn,i,'ชื่อตรงกัน')}
 for(const tn of need){if(done(tn)||have.has(tn.toLowerCase()))continue;const k=normName(tn);if(k.length<3)continue;let best=-1,bs=0;
  images.forEach((im,i)=>{if(used.has(i))return;const m=normName(im.name);if(m.length<3)return;let sc=0;if(m.includes(k)||k.includes(m))sc=Math.min(m.length,k.length)/Math.max(m.length,k.length)+.3;else{const L=Math.max(k.length,m.length),d=lev(k,m);if(L>=4&&d<=2)sc=1-d/L}if(sc>bs){bs=sc;best=i}});
  if(best>=0&&bs>=.5)take(tn,best,'ชื่อใกล้เคียง')}
 const leftTex=need.filter(n=>!done(n)&&!have.has(n.toLowerCase())),leftImg=images.map((_,i)=>i).filter(i=>!used.has(i));if(leftTex.length===1&&leftImg.length===1)take(leftTex[0],leftImg[0],'เหลือคู่เดียว');
 return{matched:res.map(r=>({tex:r.tex,image:r.image.name,how:r.how})),images:res.map(r=>({...r.image,name:r.tex})),unmatchedTex:need.filter(n=>!done(n)&&!have.has(n.toLowerCase())),unmatchedImg:images.filter((_,i)=>!used.has(i)).map(i=>i.name)}}
// .ytd for the converted vehicle: used SA textures + 4x4 solid-colour textures (mc_RRGGBB) for untextured / missing materials
export async function buildSaYtd(txd,texNames,donorYtd=null,images=[]){const want=new Set(texNames.map(n=>n.toLowerCase())),map=new Map();
 for(const t of txd.filter(t=>want.has(t.name.toLowerCase()))){const b=txdToYtdTextures([t])[0];map.set(t.name.toLowerCase(),b.format==='bgra'&&t.rgba&&(t.width>8||t.height>8)?lazyTex(t.name,t.rgba,t.width,t.height):shrinkTexture(b))}
 for(const im of images){const k=String(im.name).toLowerCase();if(want.has(k))map.set(k,lazyTex(im.name,im.rgba,im.w,im.h))} // a picture named like a texture wins over the .txd's
 const list=[...map.values()];
 for(const n of texNames){const m=/^mc_([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(n);if(!m)continue;const rgba=new Uint8Array(64);for(let i=0;i<16;i++){rgba[4*i]=parseInt(m[1],16);rgba[4*i+1]=parseInt(m[2],16);rgba[4*i+2]=parseInt(m[3],16);rgba[4*i+3]=255}
  list.push({name:n,width:4,height:4,format:'bgra',levels:bgraLevels(rgba,4,4,mipCount(4,4))})}
 if(donorYtd)return await fillDonorYtd(donorYtd,list); // no silent fallback: a from-scratch .ytd is rejected by the runner
 return buildYtd(list.map(t=>t.lazy?rgbaToTexture(t.name,t.src.rgba,t.src.w,t.src.h):t))}
// Fill the donor's own texture dictionary: its page layout / flags / structure stay byte-identical (the runner rejects dictionaries built from scratch);
// every new texture takes over a donor slot that is big enough (data, size, format, name); the hash/pointer arrays are re-sorted.
export async function fillDonorYtd(donorBytes,list){const res=await readResource(donorBytes),d=new Uint8Array(res.data),sys=res.systemSize,dv=new DataView(d.buffer),enc=new TextEncoder(),dec=new TextDecoder();
 const n=dv.getUint16(0x38,true),parr=dv.getUint32(0x30,true)-0x50000000,harr=dv.getUint32(0x20,true)-0x50000000,slots=[];
 for(let i=0;i<n;i++){const so=dv.getUint32(parr+8*i,true)-0x50000000,np=dv.getUint32(so+0x28,true)-0x50000000;let e=np;while(d[e])e++;
  slots.push({so,np,nl:e-np+1,name:dec.decode(d.subarray(np,e)),al:(dv.getUint32(so+0x40,true)&0x0fffffff)-1,dp:dv.getUint32(so+0x70,true)-0x60000000,used:null})}
 const need=t=>Math.ceil(texBytes(t)/4096)*4096,low=s=>s.toLowerCase(),ours=list.map(t=>{const n=String(t.name).replace(/[^\x20-\x7E]/g,'_');return t.lazy?{...t,name:n}:shrinkTexture({...t,name:n})}).map(t=>({...t,al:need(t)})).sort((a,b)=>b.al-a.al),assigned=[];
 if(ours.length>slots.length)throw new Error('พื้นผิว '+ours.length+' แบบ มากกว่าช่องของรถฐาน ('+slots.length+') — ลดจำนวนพื้นผิวในรถ SA หรือใช้รถฐานที่มีพื้นผิวมากกว่า');
 for(let k=0;k<ours.length;k++){let t=ours[k],pick=null;for(;;){const fits=slots.filter(s=>!s.used&&s.al>=t.al&&s.dp+s.al<=d.length-sys);pick=fits.find(s=>low(s.name)===low(t.name))||fits.sort((a,b)=>a.al-b.al)[0];if(pick||(t.lazy?Math.max(t.width,t.height)<=4:t.levels.length<=1))break;t=t.lazy?shrinkLazy(t):{...t,width:Math.max(1,t.width>>1),height:Math.max(1,t.height>>1),levels:t.levels.slice(1)};t.al=need(t)} // too big for every free slot: use the next smaller mip
  if(!pick)throw new Error('ไม่มีช่องในรถฐานพอสำหรับพื้นผิว '+t.name);
  if(t.lazy){const src=t.src;t={...bestFitTexture(t.name,src.rgba,src.w,src.h,pick.al,{maxDim:Math.max(t.width,t.height),allowBgra:false}),src,fromLazy:true};t.al=need(t)} // sharpest DXT that fits this slot
  ours[k]=t;pick.used=t;assigned[k]=pick}
 // pass 2: slots nobody got are free — textures that came from a picture move into a free slot big enough for UNCOMPRESSED BGRA at the same size (no block artefacts at all)
 const lim=d.length-sys;for(const x of ours.map((t,k)=>({t,k})).filter(x=>x.t.fromLazy&&x.t.format!=='bgra').sort((a,b)=>a.t.al-b.t.al)){const t=x.t,src=t.src;
  const free=slots.filter(s=>!s.used&&s.dp+s.al<=lim).sort((a,b)=>a.al-b.al);for(const f of free){const nt=bestFitTexture(t.name,src.rgba,src.w,src.h,f.al,{maxDim:Math.max(t.width,t.height)});
   if(nt.format==='bgra'&&nt.width===t.width&&nt.height===t.height){nt.al=need(nt);nt.src=src;nt.fromLazy=true;assigned[x.k].used=null;f.used=nt;assigned[x.k]=f;ours[x.k]=nt;break}}}
 let pool=Math.ceil(Math.max(...slots.map(s=>s.np+s.nl))/16)*16;const nameAt=str=>{const b=enc.encode(str);if(pool+b.length+1>sys)throw new Error('พื้นที่ชื่อพื้นผิวไม่พอ');d.fill(0,pool,pool+b.length+1);d.set(b,pool);const o=pool;pool=Math.ceil((pool+b.length+1)/16)*16;return o};
 const newNames=new Set(ours.map(t=>low(t.name)));let k=0;
 for(const s of slots){if(s.used){const t=s.used,f=FMT[t.format];if(!f)throw new Error('รูปแบบพื้นผิวไม่รองรับ: '+t.format);
   d.fill(0,sys+s.dp,sys+s.dp+s.al);let o=sys+s.dp;for(const l of t.levels){d.set(l,o);o+=l.length}
   dv.setUint32(s.so+0x40,(0x20000001+t.al)>>>0,true);dv.setUint16(s.so+0x50,t.width,true);dv.setUint16(s.so+0x52,t.height,true);dv.setUint16(s.so+0x54,1,true);
   dv.setUint16(s.so+0x56,t.format==='bgra'?t.width*4:t.format==='a8'?t.width:Math.max(1,(t.width+3)>>2)*BS[t.format]/4,true);dv.setUint32(s.so+0x58,f,true);dv.setUint32(s.so+0x5C,t.levels.length<<8,true);
   s.name=t.name;dv.setUint32(s.so+0x28,0x50000000+nameAt(t.name),true)}
  else if(newNames.has(low(s.name))){s.name='unused_'+(k++);dv.setUint32(s.so+0x28,0x50000000+nameAt(s.name),true)}}
 const order=slots.map(s=>({s,h:joaat(s.name)})).sort((a,b)=>a.h-b.h||(a.s.name<b.s.name?-1:1));
 order.forEach((x,i)=>{dv.setUint32(parr+8*i,0x50000000+x.s.so,true);dv.setUint32(parr+8*i+4,0,true);dv.setUint32(harr+4*i,x.h,true)});
 const comp=await deflateRaw(d),out=new Uint8Array(16+comp.length);out.set(donorBytes.subarray(0,16));out.set(comp,16);
 return{bytes:out,stats:{count:n,replaced:ours.length,inPlace:true,compressed:out.length,sizes:ours.map(t=>({name:t.name,w:t.width,h:t.height,format:t.format,srcW:t.src?t.src.w:t.width,srcH:t.src?t.src.h:t.height}))}}}

// ---- donor slimming (for bundling a donor with the app): the converter overwrites the donor's old geometry buffers and most of its textures anyway ----
// stripDonorYft: zero the old vertex/index buffers of the high LOD (keeps every structure / pointer / flag byte-identical)
export async function stripDonorYft(bytes){const res=await readResource(bytes),c=ctxOf(res),d=new Uint8Array(res.data),frag=c.ptr(0x30);let dr;if(looksLikeDrawable(c,frag))dr=frag;else if(looksLikeDrawable(c,0))dr=0;else dr=findDrawables(c)[0];
 const lp=c.ptr(dr+0x50),arr=c.ptr(lp),mp=c.ptr(arr),ga=c.ptr(mp+8),gc=c.u16(mp+0x10),slots=[];
 for(let g=0;g<gc;g++){const gp=c.ptr(ga+8*g),vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);slots.push({stride:c.u16(vb+8),vdata:c.ptr(vb+0x10),vcount:c.u32(vb+0x18),idata:c.ptr(ib+0x10),icount:c.u32(ib+8)})}
 for(const [x,y] of capacityOf(c,slots.slice(1)))if(y<=res.systemSize)d.fill(0,x,y); // slot 0 stays: the converter reads its triangle winding to decide whether SA faces must be flipped
 const comp=await deflateRaw(d),out=new Uint8Array(16+comp.length);out.set(bytes.subarray(0,16));out.set(comp,16);return out}
// stripDonorYtd: keep only the textures the donor's shaders still reference by name (normal / spec / dirt maps ...); every other slot keeps its structure but its pixel data is zeroed
export async function stripDonorYtd(ytdBytes,yftBytes){const yr=await readResource(yftBytes),c=ctxOf(yr),frag=c.ptr(0x30),dr=looksLikeDrawable(c,frag)?frag:findDrawables(c)[0],sg=c.ptr(dr+0x10),sa=c.ptr(sg+0x10),sc=c.u16(sg+0x18),keep=new Set();
 for(let i=0;i<sc;i++){const sh=c.ptr(sa+8*i),pp=c.ptr(sh),dn=c.d[sh+0x10];for(let k=0;k<dn;k++)if(c.d[pp+16*k]===0){const dp=c.ptr(pp+16*k+8);if(dp<0)continue;const np=c.ptr(dp+0x28);if(np<0)continue;let e=np;while(c.d[e])e++;keep.add(new TextDecoder().decode(c.d.subarray(np,e)).toLowerCase())}}
 const res=await readResource(ytdBytes),d=new Uint8Array(res.data),dv=new DataView(d.buffer),sys=res.systemSize,n=dv.getUint16(0x38,true),parr=dv.getUint32(0x30,true)-0x50000000;let zeroed=0,kept=0;
 for(let i=0;i<n;i++){const so=dv.getUint32(parr+8*i,true)-0x50000000,np=dv.getUint32(so+0x28,true)-0x50000000;let e=np;while(d[e])e++;const nm=new TextDecoder().decode(d.subarray(np,e)).toLowerCase();
  if(keep.has(nm)){kept++;continue}const al=(dv.getUint32(so+0x40,true)&0x0fffffff)-1,dp=dv.getUint32(so+0x70,true)-0x60000000;if(al>0&&sys+dp+al<=d.length){d.fill(0,sys+dp,sys+dp+al);zeroed++}}
 const comp=await deflateRaw(d),out=new Uint8Array(16+comp.length);out.set(ytdBytes.subarray(0,16));out.set(comp,16);return{bytes:out,kept,zeroed}}

export async function ytdSlotCount(bytes){const res=await readResource(bytes);return new DataView(res.data.buffer,res.data.byteOffset,res.data.length).getUint16(0x38,true)}
// the donor's .ytd has a fixed number of texture slots: merge near-identical solid colours, then turn the least used textures into their average colour
export function limitTextures(groups,max,txd=[]){const hex=c=>c.map(v=>v.toString(16).padStart(2,'0')).join(''),cnt=gs=>new Set(gs.map(g=>g.tex.toLowerCase())).size;if(cnt(groups)<=max)return{groups,changed:0};
 const avg=name=>{const t=txd.find(x=>x.name.toLowerCase()===name.toLowerCase());if(!t||!t.rgba)return[160,160,160];let r=0,g=0,b=0,n=0;const st=Math.max(1,(t.rgba.length>>2)>>12);for(let i=0;i<t.rgba.length;i+=4*st){r+=t.rgba[i];g+=t.rgba[i+1];b+=t.rgba[i+2];n++}return[Math.round(r/n),Math.round(g/n),Math.round(b/n)]};
 const regroup=list=>{const m=new Map();for(const g of list){const k=(g.solid?'c:'+hex(g.color):'t:'+g.tex.toLowerCase())+(g.tag?'#'+g.tag:''),x=m.get(k);if(x)x.parts=x.parts.concat(g.parts);else m.set(k,{...g,key:k,parts:g.parts.slice()})}return[...m.values()]};
 let gs=groups;const qz=(c,q)=>c.map(v=>Math.min(255,Math.round(v/q)*q));
 for(const q of [8,16,32,64]){gs=regroup(gs.map(g=>g.solid?{...g,color:qz(g.color,q),tex:'mc_'+hex(qz(g.color,q))}:g));if(cnt(gs)<=max)return{groups:gs,changed:q}}
 const use=g=>g.parts.reduce((t,p)=>t+p.pos.length/3,0);
 while(cnt(gs)>max){const cand=gs.filter(g=>!g.solid).sort((a,b)=>use(a)-use(b))[0];if(!cand)break;const c=qz(avg(cand.tex),16);gs=regroup(gs.map(g=>g===cand?{...g,solid:true,color:c,tex:'mc_'+hex(c)}:g))}
 return{groups:gs,changed:-1}}
