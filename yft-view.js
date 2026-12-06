import * as THREE from 'three';
import {readResource} from './rpf.js';
import {parseFragment} from './yft.js';
// bytes = standalone .yft file (RSC7 header + deflate). GTA is Z-up/Y-forward, three.js is Y-up, so the root is rotated -90° on X.
export async function buildYft(bytes,name='yft'){
 const fr=parseFragment(await readResource(bytes));const lod=fr.lods.high||fr.lods.med||fr.lods.low||fr.lods.vlow;if(!lod)throw new Error('ไม่พบโมเดลใน YFT');
 const root=new THREE.Group();root.name=name;root.rotation.x=-Math.PI/2;let verts=0,tris=0,parts=0;
 for(const m of lod)for(const g of m.geoms){const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(g.positions,3));geo.setAttribute('normal',new THREE.BufferAttribute(g.normals,3));geo.setAttribute('uv',new THREE.BufferAttribute(g.uvs,2));geo.setIndex(new THREE.BufferAttribute(g.indices,1));
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0xb7bfd2,metalness:.25,roughness:.55,side:THREE.DoubleSide}));mesh.name=`part_${g.index}`;mesh.userData.geom=g.index;root.add(mesh);verts+=g.vertexCount;tris+=g.indices.length/3;parts++}
 return{root,stats:{parts,verts,tris}}}
