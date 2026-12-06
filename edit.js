// Edits applied to a standalone .yft (RSC7 header + deflate). Deleting a part = every index of that geometry -> 0, so all its
// triangles become degenerate (zero area, invisible). Sizes, pointers and flags are untouched.
import {readResource,deflateRaw} from './rpf.js';
import {parseFragment} from './yft.js';
export async function deleteGeoms(bytes,set){const res=await readResource(bytes),fr=parseFragment(res),lod=fr.lods.high;if(!lod)throw new Error('ไม่พบ LOD high ใน YFT');
 let total=0,removed=0;for(const m of lod)for(const g of m.geoms){total++;if(set.has(g.index)){res.data.fill(0,g.idataOff,g.idataOff+g.indices.length*2);removed++}}
 const comp=await deflateRaw(res.data);if(comp.length+16>0xFFFFFE)throw new Error('YFT หลังบีบอัดใหญ่เกิน 16 MB — ยังเขียนลง RPF ไม่ได้');
 const out=new Uint8Array(16+comp.length);out.set(bytes.subarray(0,16));out.set(comp,16);return{bytes:out,total,removed}}
