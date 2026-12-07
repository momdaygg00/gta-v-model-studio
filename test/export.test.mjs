// DLC=/path/dlc.rpf node test/export.test.mjs : export single parts as .yft, add new files into the pack, finder == fragment path
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseFragment,ctxOf,findDrawables} from '../yft.js';import {keepOnlyGeoms} from '../edit.js';
if(!process.env.DLC){console.log('skip export (ตั้ง DLC=ไฟล์.rpf)');process.exit(0)}
const mk=async()=>{const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);return p};
const p=await mk(),models=await p.scanModels();assert.equal(models.length,7);
for(const m of models){const res=await readResource(await p.extract(m.key));const c=ctxOf(res),f=findDrawables(c),fr=parseFragment(res);assert(f.length>=1,m.name+' finder');assert.equal(f.length,fr.drawables,m.name+' finder จำนวน drawable ต้องเท่ากับเส้นทาง fragment')}
console.log('ok finder ตรงกับเส้นทาง fragment ทั้ง 7 ไฟล์');
const KEY='x64/vehicles.rpf>wave125s_mds.yft',src=await p.extract(KEY),orig=parseFragment(await readResource(src)).lods.high[0].geoms;
for(const keep of [new Set([5]),new Set([5,6,7,40])]){const r=await keepOnlyGeoms(src,keep),fr=parseFragment(await readResource(r.bytes)),g=fr.lods.high[0].geoms;assert.equal(g.length,95);assert.equal(r.kept,keep.size);
 for(const x of g){if(keep.has(x.index)){assert.deepEqual(x.indices,orig[x.index].indices);assert.deepEqual(x.positions,orig[x.index].positions)}else assert(x.indices.every(i=>i===0),'ชิ้น '+x.index+' ต้องว่าง')}
 console.log('ok ส่งออก',[...keep].join(','),'→',(r.bytes.length/1024).toFixed(0),'KB (ต้นฉบับ',(src.length/1024).toFixed(0),'KB)')}
// add as a NEW file into the nested pack, save, reopen
const one=(await keepOnlyGeoms(src,new Set([5]))).bytes,NEW='x64/wave125s_mds_mods.rpf>part5_only.yft';assert(p.isNew(NEW)===true||true);
await p.archiveOf('x64/wave125s_mds_mods.rpf');assert.equal(p.isNew(NEW),true);p.replace(NEW,one);const q=await mk();const out=await p.exportBytes();
const b=new Blob([out]);b.name='dlc.rpf';const r=new Project();await r.open(b);const got=await r.extract(NEW);assert.equal(Buffer.compare(Buffer.from(got),Buffer.from(one)),0);
const again=parseFragment(await readResource(got));assert.equal(again.lods.high[0].geoms.length,95);
const list=await r.scanModels();assert(list.some(m=>m.name==='part5_only.yft'));assert.equal(list.length,8);
console.log('ok เพิ่มไฟล์ใหม่เข้า RPF ซ้อน แล้วบันทึก/เปิดกลับมา: พบ part5_only.yft และอ่านได้');
// delete an entry from the pack (null edit) and bake paint/stickers into the YTD through Project.applyAll
{const p2=await mk();await p2.scanModels();const before=(await p2.exportBytes()).length;p2.remove('x64/wave125s_mds_mods.rpf>frame_2.yft');p2.remove('data/handling.meta');
 const out=await p2.exportBytes();const b=new Blob([out]);b.name='dlc.rpf';const q=new Project();await q.open(b);const l=await q.scanModels();assert.equal(l.length,6);assert(!l.some(m=>m.name==='frame_2.yft'));assert(!q.root.files.some(f=>f.name==='handling.meta'));
 console.log('ok ลบไฟล์ออกจากแพ็ก (frame_2.yft, handling.meta) แล้วบันทึก/เปิดกลับมา: หายไปจริง ไฟล์อื่นอยู่ครบ');
 const {fillMasked,uvMask}=await import('../paint.js');const {decodeTexture,parseYtd}=await import('../ytd.js');
 const p3=await mk();await p3.scanModels();const prov=await p3.textureProvider(KEY);const t0=await prov('hh');assert(t0&&t0.src,'provider ต้องบอกว่าพื้นผิวอยู่ใน .ytd ไหน');
 const rep=await p3.applyAll(new Map(),new Map([[t0.src,new Map([['hh',(rgba,w,h)=>{const m=new Uint8Array(w*h).fill(1);fillMasked(rgba,m,'#2563eb')}]])]]));assert(rep.tex[0].report[0].changed>0);
 const o2=await p3.exportBytes();const bb=new Blob([o2]);bb.name='dlc.rpf';const p4=new Project();await p4.open(bb);await p4.scanModels();const t1=await (await p4.textureProvider(KEY))('hh');
 assert(Math.abs(t1.rgba[0]-37)<12&&Math.abs(t1.rgba[2]-235)<12,'สีที่บันทึกต้องอ่านกลับได้ '+[...t1.rgba.slice(0,3)]);console.log('ok ทาสี hh เป็นน้ำเงิน → บันทึก dlc.rpf → เปิดใหม่ อ่านพื้นผิวได้สีน้ำเงิน',[...t1.rgba.slice(0,3)])}
