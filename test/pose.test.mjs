// DLC=dlc.rpf node test/pose.test.mjs : riding-pose bones — math matches the file, an edit touches exactly the 3 copies of the translation, nothing else changes
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {readSkeleton,applyPose,applyPoseByName,checkSkeleton,POSE_BONES,objPos,localOf} from '../pose.js';import {listMaterials} from '../texman.js';
if(!process.env.DLC){console.log('skip pose');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='d.rpf';const p=new Project();await p.open(b);
for(const key of [process.env.YFT||'x64/vehicles.rpf>wave125s_mds.yft','x64/vehicles.rpf>wave125s_mds_hi.yft']){
 const bytes=await p.baseBytes(key),sk=await readSkeleton(bytes),chk=await checkSkeleton(bytes);
 console.log(key.split('>').pop(),'bones',sk.count,'| inverse-matrix check: worst error',chk.worstInverseError.toExponential(2));assert(chk.worstInverseError<2e-3,'object/inverse matrices agree with the local matrices');
 const pose=sk.bones.filter(x=>POSE_BONES.includes(x.name));console.log(' pose bones:',pose.map(x=>x.name+(x.leaf?'':'(has children)')).join(', '));assert(pose.length>=3);
 const seat=sk.bones.find(x=>x.name==='seat_f'),grip=sk.bones.find(x=>x.name==='hbgrip_l');assert(seat&&seat.leaf&&grip&&grip.leaf);
 const nt=[seat.t[0]+0.02,seat.t[1]-0.05,seat.t[2]+0.10],gt=[grip.t[0]-0.03,grip.t[1]+0.04,grip.t[2]];
 const out=await applyPose(bytes,new Map([[seat.i,nt],[grip.i,gt]])),sk2=await readSkeleton(out),chk2=await checkSkeleton(out);
 const s2=sk2.bones.find(x=>x.name==='seat_f'),g2=sk2.bones.find(x=>x.name==='hbgrip_l');
 for(let k=0;k<3;k++){assert(Math.abs(s2.t[k]-nt[k])<1e-6&&Math.abs(g2.t[k]-gt[k])<1e-6)}
 assert(Math.abs(s2.obj[1]-nt[1])<1e-5,'object position follows (parent chassis = identity)');assert(chk2.worstInverseError<2e-3,'inverse matrices still consistent after the edit: '+chk2.worstInverseError);
 // exactly the 3 copies × 2 bones changed; nothing else (same decompressed size)
 const A=(await readResource(bytes)).data,B=(await readResource(out)).data;assert.equal(A.length,B.length);let diff=0;const where=[];for(let i=0;i<A.length;i++)if(A[i]!==B[i]){diff++;where.push(i)}
 console.log(' changed bytes:',diff,'(of',A.length,') → in',new Set(where.map(o=>o>>>8)).size,'distinct 256-byte blocks');assert(diff>0&&diff<=2*3*3*4,'only the translation floats changed (≤72 bytes)');
 // every other bone untouched, materials still readable
 for(const x of sk.bones)if(x.i!==seat.i&&x.i!==grip.i){const y=sk2.bones[x.i];assert.deepEqual(y.t,x.t);assert.deepEqual(y.obj,x.obj)}
 const m1=await listMaterials(bytes),m2=await listMaterials(out);assert.deepEqual(m2.map(x=>x.shader+x.textures),m1.map(x=>x.shader+x.textures));
 // a bone with children is refused
 const hb=sk.bones.find(x=>x.name==='handlebars');await assert.rejects(()=>applyPose(bytes,new Map([[hb.i,[0,0,0]]])),/กระดูกปลาย/);
 console.log(' ok: seat_f',seat.t.map(v=>v.toFixed(3)).join(','),'→',nt.map(v=>v.toFixed(3)).join(','),'| hbgrip_l',grip.t.map(v=>v.toFixed(3)).join(','),'→',gt.map(v=>v.toFixed(3)).join(','))}
// by-name edit on the _hi file + object/local conversion round trip
{const hiKey='x64/vehicles.rpf>wave125s_mds_hi.yft',hb=await p.baseBytes(hiKey),sk=await readSkeleton(hb),g=sk.bones.find(x=>x.name==='hbgrip_r'),nt=[g.t[0]+0.05,g.t[1],g.t[2]-0.02];
 const out=await applyPoseByName(hb,new Map([['hbgrip_r',nt],['nonexistent',[0,0,0]]])),g2=(await readSkeleton(out)).bones.find(x=>x.name==='hbgrip_r');assert(Math.abs(g2.t[0]-nt[0])<1e-6);
 const P=objPos(g,nt),back=localOf(g,P);assert(back.every((v,k)=>Math.abs(v-nt[k])<1e-5),'objPos/localOf round trip');console.log('ok by-name + round trip')}
console.log('ok pose');
