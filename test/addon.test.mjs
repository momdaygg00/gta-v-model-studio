// DLC=dlc.rpf DFF=x.dff TXD=x.txd node test/addon.test.mjs : full conversion SA bike -> add-on dlc.rpf, then reopen the result and check it end to end
import {readFileSync,writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseFragment} from '../yft.js';import {parseDff,parseTxd} from '../rw.js';import {prepareSa,convertToYft,buildSaYtd} from '../sa2yft.js';import {buildAddonPack} from '../addon.js';
if(!process.env.DLC||!process.env.DFF||!process.env.TXD){console.log('skip addon (ตั้ง DLC= DFF= TXD=)');process.exit(0)}
const open=async buf=>{const b=new Blob([buf]);b.name='dlc.rpf';const p=new Project();await p.open(b);return p};
const p=await open(readFileSync(process.env.DLC)),KEY='x64/vehicles.rpf>wave125s_mds.yft';
const dff=parseDff(new Uint8Array(readFileSync(process.env.DFF))),txd=parseTxd(new Uint8Array(readFileSync(process.env.TXD))),{groups}=prepareSa(dff,txd);
const lo=await convertToYft(await p.baseBytes(KEY),groups),hi=await convertToYft(await p.baseBytes('x64/vehicles.rpf>wave125s_mds_hi.yft'),groups),ytd=await buildSaYtd(txd,lo.texNames);
const pack=await buildAddonPack(p,{baseKey:KEY,newName:'NRG500',yft:lo.bytes,hi:hi.bytes,ytd:ytd.bytes});writeFileSync('/tmp/addon_dlc.rpf',pack.bytes);
console.log('แพ็ก',(pack.bytes.length/1048576).toFixed(1),'MB |',JSON.stringify(pack.info));
const q=await open(pack.bytes),paths=q.root.files.map(f=>f.path);console.log('root:',paths.filter(x=>!x.includes('/lang/')).join(', '));
assert(!paths.some(x=>/wave125s/i.test(x)),'ต้องไม่เหลือชื่อรถฐาน');assert(!paths.some(x=>/mods\.rpf$/i.test(x)));
const inner=await q.archiveOf('x64/vehicles.rpf');console.log('x64/vehicles.rpf:',inner.files.map(f=>f.path).join(', '));assert.deepEqual(inner.files.map(f=>f.path).sort(),['nrg500.ytd','nrg500.yft','nrg500_hi.yft'].sort());
const T=async n=>new TextDecoder().decode(await q.extract(n));const content=await T('content.xml'),setup=await T('setup2.xml'),veh=await T('data/vehicles.meta'),cv=await T('data/carvariations.meta');
assert(content.includes('dlc_nrg500:/data/vehicles.meta')&&!/wave125s|mods\.rpf/i.test(content),'content.xml');assert(setup.includes('<deviceName>dlc_nrg500</deviceName>')&&setup.includes('<nameHash>nrg500</nameHash>')&&setup.includes('nrg500_AUTOGEN'),'setup2.xml');
assert(veh.includes('<modelName>nrg500</modelName>')&&veh.includes('<txdName>nrg500</txdName>')&&veh.includes('<handlingId>nrg500</handlingId>'),'vehicles.meta');assert(cv.includes('<modelName>nrg500</modelName>')&&cv.includes('<kits />'),'carvariations.meta');
assert((await T('data/handling.meta')).includes('nrg500'));
// the converted model + its textures, read back from the finished pack
await q.scanModels();const mk='x64/vehicles.rpf>nrg500.yft',fr=parseFragment(await readResource(await q.extract(mk))),prov=await q.textureProvider(mk);let okTex=0,n=0;
for(const g of fr.lods.high.flatMap(m=>m.geoms)){if(!g.indices.some(x=>x))continue;n++;const name=fr.shaders[g.shader]?.diffuse;if(name&&await prov(name))okTex++}
console.log('ชิ้นที่มีพื้นผิวจาก nrg500.ytd:',okTex,'/',n);assert.equal(okTex,n);
// untouched files must be byte-identical to the donor pack
const lang=paths.filter(x=>x.includes('/lang/'));for(const f of lang)assert.equal(Buffer.compare(Buffer.from(await q.extract(f)),Buffer.from(await p.extract(f))),0,f);
console.log('ok addon: แพ็กใหม่เปิดกลับมาครบ — ไฟล์ตั้งค่าถูกเปลี่ยนชื่อทั้งชุด พื้นผิวผูกครบ ไฟล์อื่นเหมือนต้นฉบับ');
