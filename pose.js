/* Momday — riding pose (seat / handlebar grips / foot pegs) = positions of a few leaf bones in the vehicle skeleton of a .yft.
   A bone's translation is stored in THREE places and all three are patched together: BoneData (0x50 per bone, +0x10), the local matrix array (skeleton +0x30, 0x40 per bone, translation row at +0x30)
   and the inverse object matrix array (skeleton +0x28, translation row at +0x30 = -T·Rᵀ). Nothing changes size, so the file is just re-compressed. */
import {readResource,deflateRaw} from './rpf.js';import {ctxOf,looksLikeDrawable,findDrawables} from './yft.js';
export const POSE_BONES=['seat_f','seat_r','seat_dside_f','seat_pside_f','seat_dside_r','seat_pside_r','hbgrip_l','hbgrip_r','footpeg_l','footpeg_r','steeringwheel','ik_footpeg_l','ik_footpeg_r'];
export const POSE_LABEL={seat_f:'ที่นั่งคนขับ',seat_r:'ที่นั่งคนซ้อน',seat_dside_f:'ที่นั่งคนขับ',seat_pside_f:'ที่นั่งหน้าซ้าย',seat_dside_r:'ที่นั่งหลังขวา',seat_pside_r:'ที่นั่งหลังซ้าย',hbgrip_l:'มือจับซ้าย',hbgrip_r:'มือจับขวา',footpeg_l:'ที่พักเท้าซ้าย',footpeg_r:'ที่พักเท้าขวา',steeringwheel:'พวงมาลัย',ik_footpeg_l:'ที่พักเท้าซ้าย',ik_footpeg_r:'ที่พักเท้าขวา'};
function locate(res){const c=ctxOf(res),frag=c.ptr(0x30);let dr;if(looksLikeDrawable(c,frag))dr=frag;else if(looksLikeDrawable(c,0))dr=0;else{const f=findDrawables(c);if(!f.length)throw new Error('ไม่พบโมเดลในไฟล์');dr=f[0]}
 const sk=c.ptr(dr+0x18);if(sk<=0)throw new Error('ไฟล์นี้ไม่มีโครงกระดูก');const bones=c.ptr(sk+0x20),imat=c.ptr(sk+0x28),lmat=c.ptr(sk+0x30),n=c.u16(sk+0x1a);
 if(bones<=0||imat<=0||lmat<=0||n<1||n>1024)throw new Error('โครงกระดูกอ่านไม่ได้');return{c,sk,bones,imat,lmat,n}}
function nameOf(c,S){const np=c.u32(S+0x38),hi=c.u32(S+0x3c);if(hi!==0||(np>>>28)!==5)return'';const o=np-0x50000000;let e=o;while(e<c.d.length&&c.d[e]&&e-o<48)e++;let s='';for(let k=o;k<e;k++){const ch=c.d[k];if(ch<32||ch>126)return'';s+=String.fromCharCode(ch)}return s}
const rowOf=(dv,o)=>[0,4,8,12].map(k=>dv.getFloat32(o+k,true));
function readMat(dv,base,i){const o=base+i*0x40;return{R:[rowOf(dv,o).slice(0,3),rowOf(dv,o+16).slice(0,3),rowOf(dv,o+32).slice(0,3)],T:rowOf(dv,o+48).slice(0,3)}}
const mulA=(A,B)=>({R:A.R.map(r=>[0,1,2].map(j=>r[0]*B.R[0][j]+r[1]*B.R[1][j]+r[2]*B.R[2][j])),T:[0,1,2].map(j=>A.T[0]*B.R[0][j]+A.T[1]*B.R[1][j]+A.T[2]*B.R[2][j]+B.T[j])});
// skeleton: bones[{i,name,parent,t(local),obj(object-space position),leaf}]
export async function readSkeleton(bytes){const res=await readResource(bytes),L=locate(res),{c}=L,dv=new DataView(c.d.buffer,c.d.byteOffset,c.d.length),bones=[];
 for(let i=0;i<L.n;i++){const S=L.bones+i*0x50;bones.push({i,name:nameOf(c,S),parent:dv.getInt16(S+0x32,true),t:[dv.getFloat32(S+0x10,true),dv.getFloat32(S+0x14,true),dv.getFloat32(S+0x18,true)]})}
 const kids=new Array(L.n).fill(0);for(const b of bones)if(b.parent>=0&&b.parent<L.n)kids[b.parent]++;
 const cache=[],obj=i=>cache[i]||(cache[i]=bones[i].parent>=0&&bones[i].parent<L.n&&bones[i].parent!==i?mulA(readMat(dv,L.lmat,i),obj(bones[i].parent)):readMat(dv,L.lmat,i));
 for(const b of bones){b.leaf=kids[b.i]===0;b.obj=obj(b.i).T;const par=b.parent>=0&&b.parent<L.n&&b.parent!==b.i?obj(b.parent):{R:[[1,0,0],[0,1,0],[0,0,1]],T:[0,0,0]};b.pR=par.R;b.pT=par.T} // pR/pT: parent's object matrix → object position of a local offset t = pT + t·pR
 return{bones,count:L.n}}
// moves: Map(boneIndex → new local translation [x,y,z]); only leaf bones. Returns new .yft bytes (same size, recompressed)
export async function applyPose(bytes,moves){const res=await readResource(bytes),L=locate(res),{c}=L,d=c.d,dv=new DataView(d.buffer,d.byteOffset,d.length);
 const kids=new Array(L.n).fill(0);for(let i=0;i<L.n;i++){const p=dv.getInt16(L.bones+i*0x50+0x32,true);if(p>=0&&p<L.n&&p!==i)kids[p]++}
 for(const [i,t] of moves){if(!(i>=0&&i<L.n))throw new Error('ไม่มีกระดูกหมายเลข '+i);if(kids[i])throw new Error('แก้ได้เฉพาะกระดูกปลาย (ไม่มีกระดูกลูก)');if(t.some(v=>!Number.isFinite(v)||Math.abs(v)>50))throw new Error('ตำแหน่งไม่สมเหตุสมผล');
  for(let k=0;k<3;k++){dv.setFloat32(L.bones+i*0x50+0x10+4*k,t[k],true);dv.setFloat32(L.lmat+i*0x40+0x30+4*k,t[k],true)}}
 const cache=[],obj=i=>{if(cache[i])return cache[i];const p=dv.getInt16(L.bones+i*0x50+0x32,true),m=readMat(dv,L.lmat,i);return cache[i]=p>=0&&p<L.n&&p!==i?mulA(m,obj(p)):m};
 for(const [i] of moves){const M=obj(i);for(let j=0;j<3;j++){const v=-(M.T[0]*M.R[j][0]+M.T[1]*M.R[j][1]+M.T[2]*M.R[j][2]);dv.setFloat32(L.imat+i*0x40+0x30+4*j,v,true)}} // inverse = -T·Rᵀ
 const comp=await deflateRaw(d),out=new Uint8Array(16+comp.length);out.set(bytes.subarray(0,16));out.set(comp,16);return out}
// the same maths for checking: stored inverse translation vs -T·Rᵀ recomputed from the local matrices
export async function checkSkeleton(bytes){const res=await readResource(bytes),L=locate(res),{c}=L,dv=new DataView(c.d.buffer,c.d.byteOffset,c.d.length),cache=[];
 const obj=i=>{if(cache[i])return cache[i];const p=dv.getInt16(L.bones+i*0x50+0x32,true),m=readMat(dv,L.lmat,i);return cache[i]=p>=0&&p<L.n&&p!==i?mulA(m,obj(p)):m};let worst=0;
 for(let i=0;i<L.n;i++){const M=obj(i);for(let j=0;j<3;j++){const v=-(M.T[0]*M.R[j][0]+M.T[1]*M.R[j][1]+M.T[2]*M.R[j][2]),s=dv.getFloat32(L.imat+i*0x40+0x30+4*j,true);worst=Math.max(worst,Math.abs(v-s))}}return{bones:L.n,worstInverseError:worst}}
// the same edit on another file of the same car (e.g. the _hi.yft) by bone NAME: Map(name → [x,y,z]); bones that file does not have are skipped
export async function applyPoseByName(bytes,byName){const sk=await readSkeleton(bytes),moves=new Map();for(const [n,t] of byName){const b=sk.bones.find(x=>x.name===n);if(b&&b.leaf)moves.set(b.i,t)}return moves.size?applyPose(bytes,moves):bytes}
export const objPos=(b,t)=>[0,1,2].map(j=>b.pT[j]+t[0]*b.pR[0][j]+t[1]*b.pR[1][j]+t[2]*b.pR[2][j]);
export const localOf=(b,P)=>{const d=[P[0]-b.pT[0],P[1]-b.pT[1],P[2]-b.pT[2]];return[0,1,2].map(j=>d[0]*b.pR[j][0]+d[1]*b.pR[j][1]+d[2]*b.pR[j][2])}; // inverse of objPos (rotation is orthonormal)
