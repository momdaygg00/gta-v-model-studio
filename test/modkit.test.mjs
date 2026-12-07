// DLC=/path/dlc.rpf node test/modkit.test.mjs : new .yft is registered in carcols.meta automatically (any file name)
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {openRpf,fromBytes} from '../rpf.js';import {Project} from '../project.js';import {parseKits,registerParts} from '../modkit.js';
// pure text test
const T='<K>\r\n<Kits><Item><kitName>k1</kitName><visibleMods>\r\n        <Item>\r\n          <modelName>engine_1</modelName>\r\n          <modShopLabel>engine_1</modShopLabel>\r\n          <turnOffBones><Item>engine_1</Item></turnOffBones>\r\n          <type>VMT_EXHAUST</type>\r\n        </Item>\r\n      </visibleMods></Item></Kits></K>';
const r=registerParts(T,'k1',[{name:'my_engine_1_x',tmpl:''},{name:'engine_1',tmpl:''},{name:'bad name',tmpl:''}]);
assert.equal(r.report[0].tmpl,'engine_1');assert.ok(r.report[1].same);assert.ok(r.report[2].skipped);
assert.equal(parseKits(r.text)[0].mods.length,2);assert.ok(r.text.includes('<modelName>my_engine_1_x</modelName>')&&r.text.includes('<modShopLabel>my_engine_1_x</modShopLabel>'));
{const k=parseKits(r.text)[0];assert.equal(r.text.slice(0,k.mods[0].end)+r.text.slice(k.mods[1].end),T,'ส่วนอื่นต้องไม่เปลี่ยน')}console.log('ok text');
if(!process.env.DLC){console.log('skip dlc');process.exit(0)}
const o=new Uint8Array(readFileSync(process.env.DLC)),p=new Project();p.root=await openRpf(fromBytes(o));
const MODS='x64/wave125s_mds_mods.rpf>',main='x64/vehicles.rpf>wave125s_mds.yft';
const info=await p.modkitInfo(main);assert.equal(info.kit,'2366_vehicles_modkit');assert.ok(info.mods.some(m=>m.modelName==='engine_1'));console.log('ok modkitInfo',info.kit,info.mods.map(m=>m.modelName).join(','));
const eng=await p.extract(MODS+'engine_1.yft'),nk=MODS+'wave125i_redwhite_mds_engine_1_selected.yft';
p.replace(nk,eng);p.pendingMods.set(nk,{tmpl:''});
const rep=await p.applyAll(new Map(),new Map(),main);assert.equal(rep.mods[0].tmpl,'engine_1');
const out=await p.exportBytes(),q=new Project();q.root=await openRpf(fromBytes(out));
const mods=await q.archiveOf('x64/wave125s_mds_mods.rpf');assert.ok(mods.files.some(f=>f.path==='wave125i_redwhite_mds_engine_1_selected.yft'),'ไฟล์ใหม่ต้องอยู่ในแพ็ก mods');
const t=new TextDecoder().decode(await q.baseBytes('data/carcols.meta')),old=new TextDecoder().decode(await p.root.extract(p.root.files.find(f=>f.path==='data/carcols.meta')));
const kit=parseKits(t)[0];assert.equal(kit.mods.length,6);assert.equal(kit.mods[5].modelName,'wave125i_redwhite_mds_engine_1_selected');assert.equal(kit.mods[5].type,'VMT_EXHAUST');
const stripped=t.slice(0,kit.mods[4].end)+t.slice(kit.mods[5].end);assert.equal(stripped,old,'carcols.meta ต้องต่างจากเดิมเฉพาะบล็อกที่เพิ่ม');
console.log('ok ลงทะเบียนอัตโนมัติ + ส่วนอื่นของ carcols.meta ไม่เปลี่ยน');
