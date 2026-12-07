/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// Edits applied to a standalone .yft (RSC7 header + deflate). Deleting a part = every index of that geometry -> 0, so all its
// triangles become degenerate (zero area, invisible). Sizes, pointers and flags are untouched.
import {readResource,deflateRaw} from './rpf.js';
import {parseFragment} from './yft.js';
// Keep only the given geometries of the HIGH lod (other lods are emptied). Everything else gets zero indices and (when no kept part shares
// the range) zero vertex data, so the file keeps its structure but only contains the chosen part(s) and compresses to a small size.
export async function keepOnlyGeoms(bytes,keep){const res=await readResource(bytes),fr=parseFragment(res);let total=0,kept=0;const keepR=[];
 for(const m of fr.lods.high||[])for(const g of m.geoms){total++;if(keep.has(g.index)){kept++;keepR.push([g.vdataOff,g.vdataOff+g.vertexCount*g.stride])}}
 if(!kept)throw new Error('ไม่มีชิ้นส่วนที่เลือกอยู่ในไฟล์นี้');
 for(const [lod,models] of Object.entries(fr.lods))for(const m of models)for(const g of m.geoms){if(lod==='high'&&keep.has(g.index))continue;
  res.data.fill(0,g.idataOff,g.idataOff+g.indices.length*2);const a=g.vdataOff,b=a+g.vertexCount*g.stride;if(!keepR.some(([x,y])=>a<y&&x<b))res.data.fill(0,a,b)}
 const comp=await deflateRaw(res.data);if(comp.length+16>0xFFFFFE)throw new Error('ไฟล์หลังบีบอัดใหญ่เกิน 16 MB — ยังเขียนลง RPF ไม่ได้');
 const out=new Uint8Array(16+comp.length);out.set(bytes.subarray(0,16));out.set(comp,16);return{bytes:out,total,kept}}
export async function deleteGeoms(bytes,set){const res=await readResource(bytes),fr=parseFragment(res),lod=fr.lods.high;if(!lod)throw new Error('ไม่พบ LOD high ใน YFT');
 let total=0,removed=0;for(const m of lod)for(const g of m.geoms){total++;if(set.has(g.index)){res.data.fill(0,g.idataOff,g.idataOff+g.indices.length*2);removed++}}
 const comp=await deflateRaw(res.data);if(comp.length+16>0xFFFFFE)throw new Error('YFT หลังบีบอัดใหญ่เกิน 16 MB — ยังเขียนลง RPF ไม่ได้');
 const out=new Uint8Array(16+comp.length);out.set(bytes.subarray(0,16));out.set(comp,16);return{bytes:out,total,removed}}
