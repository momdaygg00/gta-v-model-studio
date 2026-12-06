// DLC=/path/dlc.rpf node test/write.test.mjs : repack must be byte-identical when nothing is edited
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {openRpf,fromBytes,exportArchive} from '../rpf.js';
if(!process.env.DLC){console.log('skip write (ตั้ง DLC=ไฟล์.rpf)');process.exit(0)}
const o=new Uint8Array(readFileSync(process.env.DLC)),a=await openRpf(fromBytes(o)),out=await exportArchive(a);
assert.equal(Buffer.compare(Buffer.from(o),Buffer.from(out)),0,'repack ไม่ตรงกับไฟล์เดิม');console.log('ok repack dlc.rpf ตรงกับไฟล์เดิมทุกไบต์ ('+out.length+' ไบต์)');
const e=new Map([['data/vehicles.meta',new TextEncoder().encode('<a/>')]]),b=await openRpf(fromBytes(await exportArchive(a,e)));
assert.equal(new TextDecoder().decode(await b.extract(b.files.find(f=>f.name==='vehicles.meta'))),'<a/>');console.log('ok แทนที่ไฟล์แล้วเปิดกลับมาอ่านได้');
