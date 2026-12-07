// DLC=/path/dlc.rpf node test/ytd.test.mjs : every part of the sample bike must resolve to a decodable game texture
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseFragment} from '../yft.js';
if(!process.env.DLC){console.log('skip ytd (ตั้ง DLC=ไฟล์.rpf)');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);const models=await p.scanModels();assert(p.ytds.length>=1,'ไม่พบ .ytd');
for(const m of models){const fr=parseFragment(await readResource(await p.extract(m.key)));const prov=await p.textureProvider(m.key);let n=0,ok=0;
 for(const g of fr.lods.high.flatMap(x=>x.geoms)){n++;const dn=fr.shaders[g.shader]?.diffuse;const t=dn&&await prov(dn);if(t){assert.equal(t.rgba.length,t.width*t.height*4);ok++}}
 console.log(m.name.padEnd(22),ok+'/'+n,'ชิ้นมีพื้นผิว');if(m.name==='wave125s_mds.yft')assert.equal(ok,n,'ตัวถังหลักต้องมีพื้นผิวครบ')}
console.log('ok ytd: อ่านพื้นผิวจากเกมและผูกกับชิ้นส่วนได้');
// imported (extra) .ytd from the device is searched too
{const {readFileSync:rf}=await import('node:fs');const pr=new Project();const probe=new Project();const bb=new Blob([rf(process.env.DLC)]);bb.name='dlc.rpf';await probe.open(bb);await probe.scanModels();
 const ytdBytes=await probe.extract(probe.ytds[0]);pr.addExtraYtd('car.ytd',ytdBytes);const tp=await pr.textureProvider('x.yft'),t=await tp('hh');assert(t&&t.src==='extra:car.ytd');assert.equal((await tp('does_not_exist')),null);assert(pr.texMisses.has('does_not_exist'));console.log('ok ytd เสริมจากเครื่อง: ค้นหาพื้นผิวเจอ และรายงานชิ้นที่ไม่พบ')}
