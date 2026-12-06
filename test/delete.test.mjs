// DLC=/path/dlc.rpf node test/delete.test.mjs : deleting parts must be written into the saved dlc.rpf
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseFragment} from '../yft.js';
if(!process.env.DLC){console.log('skip delete (ตั้ง DLC=ไฟล์.rpf)');process.exit(0)}
const mk=async buf=>{const b=new Blob([buf]);b.name='dlc.rpf';const p=new Project();await p.open(b);return p};
const p=await mk(readFileSync(process.env.DLC));const KEY='x64/vehicles.rpf>wave125s_mds.yft',HI='x64/vehicles.rpf>wave125s_mds_hi.yft',ENG='x64/wave125s_mds_mods.rpf>engine_1.yft';
const geoms=async(pp,k)=>{const fr=parseFragment(await readResource(await pp.extract(k)));return fr.lods.high.flatMap(m=>m.geoms)};
const orig=await geoms(p,KEY),origEng=await geoms(p,ENG);const gone=new Set([0,5,40]);
const rep=await p.applyDeletions(new Map([[KEY,gone]]));console.log(rep.map(r=>`${r.key.split('>').pop()}: ลบ ${r.removed}/${r.total}`).join(' | '));
const out=await p.exportBytes();const q=await mk(out);
for(const k of [KEY,HI]){const g=await geoms(q,k);assert.equal(g.length,95);for(const x of g){if(gone.has(x.index))assert(x.indices.every(i=>i===0),k+' ชิ้น '+x.index+' ต้องว่าง');else{const o=orig[x.index];assert.deepEqual(x.indices,o.indices);assert.deepEqual(x.positions,o.positions)}}}
const eng=await geoms(q,ENG);assert.equal(eng.length,origEng.length);eng.forEach((x,i)=>assert.deepEqual(x.indices,origEng[i].indices));
const ytd=async pp=>Buffer.from(await pp.extract('x64/vehicles.rpf>wave125s_mds.ytd'));assert.equal(Buffer.compare(await ytd(p.constructor===Project?await mk(readFileSync(process.env.DLC)):p),await ytd(q)),0);
assert.equal(Buffer.compare(Buffer.from(await q.extract('content.xml')),Buffer.from(await (await mk(readFileSync(process.env.DLC))).extract('content.xml'))),0);
// undo before saving: empty deletion set -> output identical to the original dlc.rpf
await p.applyDeletions(new Map([[KEY,new Set()]]));const same=await p.exportBytes();assert.equal(Buffer.compare(Buffer.from(same),readFileSync(process.env.DLC)),0);
console.log('ok ลบชิ้น 0,5,40 → บันทึกลง dlc.rpf แล้วเปิดกลับมา: ชิ้นที่ลบว่าง ชิ้นอื่น/ไฟล์อื่นเหมือนเดิม; ยกเลิกการลบ → ไฟล์เหมือนต้นฉบับ');
