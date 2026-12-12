/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
import * as THREE from 'three';
import {parseDff,parseTxd,transformPoint} from './rw.js';
import {makeTexture} from './yft-view.js';
// GTA SA (.dff + optional .txd) -> THREE.Group. Z-up like GTA V, so the same -90° X rotation as vehicles is used.
export function buildSa(dffBytes,txdBytes,name='sa.dff',images=[]){
 const dff=parseDff(dffBytes),txd=txdBytes?parseTxd(txdBytes):[];const texByName=new Map(),made=new Map();for(const t of txd)texByName.set(t.name.toLowerCase(),t);for(const im of images)texByName.set(String(im.name).toLowerCase(),{rgba:im.rgba,width:im.w,height:im.h}); // a picture named like a texture wins over the .txd's (same rule as the converter)
 
 const texFor=n=>{const k=String(n||'').toLowerCase();if(!k)return null;if(made.has(k))return made.get(k);const t=texByName.get(k);const tx=t?makeTexture({rgba:t.rgba,width:t.width,height:t.height}):null;made.set(k,tx);return tx};
 const root=new THREE.Group();root.name=name;root.rotation.x=-Math.PI/2;let verts=0,tris=0,parts=0;const missing=new Set(),used=new Set();
 dff.atomics.forEach((a,ai)=>{const g=dff.geometries[a.geometry],f=dff.frames[a.frame];if(!g||!f||!g.positions)return;
  const n=g.vertexCount,pos=new Float32Array(n*3),nor=g.normals?new Float32Array(n*3):null,w=f.world;
  for(let i=0;i<n;i++){const p=transformPoint(w,g.positions[3*i],g.positions[3*i+1],g.positions[3*i+2]);pos[3*i]=p[0];pos[3*i+1]=p[1];pos[3*i+2]=p[2];
   if(nor){const x=g.normals[3*i],y=g.normals[3*i+1],z=g.normals[3*i+2];nor[3*i]=x*w.r[0]+y*w.r[3]+z*w.r[6];nor[3*i+1]=x*w.r[1]+y*w.r[4]+z*w.r[7];nor[3*i+2]=x*w.r[2]+y*w.r[5]+z*w.r[8]}}
  const aPos=new THREE.BufferAttribute(pos,3),aNor=nor?new THREE.BufferAttribute(nor,3):null,aUv=g.uvs?new THREE.BufferAttribute(g.uvs,2):null;
  const buckets=new Map();for(let i=0;i<g.tri.length;i+=4){const m=g.tri[i+3];let b=buckets.get(m);if(!b)buckets.set(m,b=[]);b.push(g.tri[i],g.tri[i+1],g.tri[i+2])}
  const label=(f.name||'').replace(/[^\x20-\x7E]/g,'').trim()||('part'+ai);
  for(const [mi,idx] of buckets){const mat=g.materials[mi]||{color:[200,200,200,255]},tex=mat.texture?texFor(mat.texture):null;
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',aPos);if(aNor)geo.setAttribute('normal',aNor);if(aUv)geo.setAttribute('uv',aUv);geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx),1));if(!aNor)geo.computeVertexNormals();
   const m=new THREE.MeshStandardMaterial({color:tex?new THREE.Color(1,1,1):new THREE.Color(mat.color[0]/255,mat.color[1]/255,mat.color[2]/255),metalness:.15,roughness:.6,side:THREE.DoubleSide});if(tex)m.map=tex;
   const mesh=new THREE.Mesh(geo,m);mesh.name=`${label}${buckets.size>1?'#'+mi:''}`;mesh.userData.tex=mat.texture||undefined;mesh.userData.sa={atomic:ai,material:mi};
   if(mat.texture){used.add(mat.texture);if(!tex)missing.add(mat.texture)}root.add(mesh);parts++;tris+=idx.length/3}
  verts+=n});
 return{root,stats:{parts,verts,tris,textures:made.size-[...made.values()].filter(v=>!v).length,missing:[...missing],used:[...used],txd:txd.length,frames:dff.frames.length}}}
