/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
import * as THREE from 'three';
import {readResource} from './rpf.js';
import {parseFragment} from './yft.js';
import {parseYtd} from './ytd.js';
// bytes = standalone .yft file (RSC7 header + deflate). GTA is Z-up/Y-forward, three.js is Y-up, so the root is rotated -90° on X.
export async function buildYft(bytes,name='yft',provider=null){
 const res=await readResource(bytes),fr=parseFragment(res);let emb=null;if(fr.embedded>=0){try{emb=parseYtd(res,fr.embedded)}catch{}}
 if(emb&&emb.textures.size){const ext=provider;provider=async n=>emb.decode(n)||(ext?await ext(n):null)}const lod=fr.lods.high||fr.lods.med||fr.lods.low||fr.lods.vlow;if(!lod)throw new Error('ไม่พบโมเดลใน YFT');
 const texCache=new Map(),texInfo=new Map();let texCount=0;
 if(provider){const names=new Set();for(const m of lod)for(const g of m.geoms){const n=fr.shaders?.[g.shader]?.diffuse;if(n)names.add(n)}
  for(const n of names){const t=await provider(n);if(!t)continue;const tx=new THREE.DataTexture(t.rgba,t.width,t.height,THREE.RGBAFormat);tx.flipY=false;tx.colorSpace=THREE.SRGBColorSpace;tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.generateMipmaps=true;tx.minFilter=THREE.LinearMipmapLinearFilter;tx.magFilter=THREE.LinearFilter;tx.needsUpdate=true;texCache.set(n,tx);texInfo.set(n.toLowerCase(),{name:n,tex:tx,w:t.width,h:t.height,rgba:t.rgba,orig:null,src:t.src||null,log:[]});texCount++}}
 const root=new THREE.Group();root.name=name;root.rotation.x=-Math.PI/2;let verts=0,tris=0,parts=0;
 for(const m of lod)for(const g of m.geoms){const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(g.positions,3));geo.setAttribute('normal',new THREE.BufferAttribute(g.normals,3));geo.setAttribute('uv',new THREE.BufferAttribute(g.uvs,2));geo.setIndex(new THREE.BufferAttribute(g.indices,1));
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0xb7bfd2,metalness:.25,roughness:.55,side:THREE.DoubleSide}));mesh.name=`part_${g.index}`;mesh.userData.geom=g.index;{const dn=fr.shaders?.[g.shader]?.diffuse,tx=texCache.get(dn);mesh.userData.tex=dn;if(tx){mesh.userData.texName=dn.toLowerCase();mesh.material.map=tx;mesh.material.color.set(0xffffff);mesh.userData.gameMap=tx}}root.add(mesh);verts+=g.vertexCount;tris+=g.indices.length/3;parts++}
 root.userData.texInfo=texInfo;return{root,stats:{parts,verts,tris,textures:texCount}}}

export function makeTexture(t){const tx=new THREE.DataTexture(t.rgba,t.width,t.height,THREE.RGBAFormat);tx.flipY=false;tx.colorSpace=THREE.SRGBColorSpace;tx.wrapS=tx.wrapT=THREE.RepeatWrapping;tx.generateMipmaps=true;tx.minFilter=THREE.LinearMipmapLinearFilter;tx.magFilter=THREE.LinearFilter;tx.needsUpdate=true;return tx}
