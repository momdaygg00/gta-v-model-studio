// DLC=dlc.rpf DFF=x.dff TXD=x.txd node test/sa2yft.test.mjs : convert a GTA SA bike into the donor Wave 125 yft and verify the result structurally
import {readFileSync,writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseFragment,ctxOf} from '../yft.js';import {parseDff,parseTxd} from '../rw.js';import {parseYtd} from '../ytd.js';import {prepareSa,convertToYft,buildSaYtd} from '../sa2yft.js';
if(!process.env.DLC||!process.env.DFF||!process.env.TXD){console.log('skip sa2yft (ตั้ง DLC= DFF= TXD=)');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);const base=await p.extract('x64/vehicles.rpf>wave125s_mds.yft');
const dff=parseDff(new Uint8Array(readFileSync(process.env.DFF))),txd=parseTxd(new Uint8Array(readFileSync(process.env.TXD)));const {groups,notes}=prepareSa(dff,txd);
console.log('กลุ่มวัสดุ',groups.length,'| ข้าม atomic',notes.skippedAtomics,'| พื้นผิวขาด',[...notes.missing].length,'| ปรับสีไม่ได้',notes.tinted);
const t0=Date.now();const r=await convertToYft(base,groups,{onProgress:m=>console.log('  ',m)});const S=r.stats;
console.log('ผลลัพธ์: ใช้',S.used,'/',S.slots,'ช่อง | จุดยอด',S.originalVertices,'→',S.vertices,(S.weldResolution?'(รวมจุดที่ความละเอียด '+S.weldResolution+')':'(ไม่ลด)'),'| สามเหลี่ยม',S.triangles,'| วัสดุใหม่',S.shaders,'| ไฟล์',(S.compressed/1048576).toFixed(2),'MB | กลับด้านหน้า',S.flipped,'|',Date.now()-t0,'ms');
assert(r.bytes.length<=0xFFFFFE,'ต้องไม่เกิน 16 MB');
const res=await readResource(r.bytes),res0=await readResource(base);
const fsz=f=>{const ss=f&15,q=((f>>27)&1)+(((f>>26)&1)<<1)+(((f>>25)&1)<<2)+(((f>>24)&1)<<3)+(((f>>17)&0x7F)<<4)+(((f>>11)&0x3F)<<5)+(((f>>7)&15)<<6)+(((f>>5)&3)<<7)+(((f>>4)&1)<<8);return(0x200<<ss)*q},pg=f=>((f>>27)&1)+((f>>26)&1)+((f>>25)&1)+((f>>24)&1)+((f>>17)&0x7F)+((f>>11)&0x3F)+((f>>7)&15)+((f>>5)&3)+((f>>4)&1);
if(r.stats.inline){console.log('ผู้ให้ (donor) เก็บทุกอย่างใน system — ตรวจโครงสร้างใน test/inline.test.mjs');process.exit(0)}
assert.equal(res.sysFlags,res0.sysFlags);assert.equal(res.systemSize,res0.systemSize);assert.equal(res.graphicsSize,fsz(res.gfxFlags));assert.equal(res.gfxFlags>>>28,res0.gfxFlags>>>28);assert.equal(res.data.length,res.systemSize+res.graphicsSize);assert.equal(res.version,res0.version);
const piPtr=ctxOf(res).ptr(0x08);assert.equal(res.data[piPtr+9],pg(res.gfxFlags),'PagesInfo ต้องตรงกับจำนวนหน้า graphics');const P=res.graphicsSize/pg(res.gfxFlags);
console.log('graphics',(res.graphicsSize/1048576).toFixed(1),'MB =',pg(res.gfxFlags),'หน้า x',P/1024,'KB | system',(res.systemSize/1048576).toFixed(1),'MB (เท่าเดิม)');
const fr=parseFragment(res),geoms=fr.lods.high.flatMap(m=>m.geoms);assert.equal(geoms.length,S.slots);
const ch=r.chunks;for(let i=0;i<ch.length;i++){const g=geoms[i],c=ch[i];assert.equal(g.vertexCount,c.n,'slot '+i+' จำนวนจุดยอด');assert.deepEqual(g.positions,c.pos);assert.deepEqual(g.uvs,c.uv);assert.deepEqual(g.indices,c.idx);assert.equal(fr.shaders[g.shader].diffuse,c.tex,'slot '+i+' ชื่อพื้นผิว')}
for(let i=ch.length;i<geoms.length;i++)assert(geoms[i].indices.every(x=>x===0),'ช่องที่ไม่ใช้ต้องว่าง');
// bounds in the file match the real geometry
const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const g of geoms.slice(0,ch.length))for(let v=0;v<g.vertexCount;v++)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],g.positions[3*v+k]);mx[k]=Math.max(mx[k],g.positions[3*v+k])}
for(let k=0;k<3;k++){assert(Math.abs(mn[k]-fr.bounds.min[k])<1e-4&&Math.abs(mx[k]-fr.bounds.max[k])<1e-4,'bounds ของ drawable ต้องตรงกับเรขาคณิต')}
for(const g of geoms.slice(0,ch.length)){const vo=g.vdataOff-res.systemSize,io=g.idataOff-res.systemSize;assert(vo>=0&&io>=0,'buffer ใหม่ต้องอยู่ใน graphics');assert(vo%P+g.vertexCount*g.stride<=P,'vertex buffer ข้ามหน้า');assert(io%P+g.indices.length*2<=P,'index buffer ข้ามหน้า')}
// every changed byte must lie in the old geometry buffers or in a known patched struct
const c0=ctxOf(res0),frag=c0.ptr(0x30),lp=c0.ptr(frag+0x50),arr=c0.ptr(lp),mp=c0.ptr(arr),ga=c0.ptr(mp+8),gc=c0.u16(mp+0x10),smp=c0.ptr(mp+0x20),bnd=c0.ptr(mp+0x18),sg=c0.ptr(frag+0x10);const ok=[[0x20,0x30],[frag+0x20,frag+0x50],[smp,smp+2*gc],[bnd,bnd+0x20*(gc+1)],[sg+0x10,sg+0x1C]];
for(let g=0;g<gc;g++){const gp=c0.ptr(ga+8*g),vb=c0.ptr(gp+0x18),ib=c0.ptr(gp+0x38);ok.push([gp,gp+0x98],[vb,vb+0x80],[ib,ib+0x80],[c0.ptr(vb+0x10),c0.ptr(vb+0x10)+c0.u32(vb+0x18)*c0.u16(vb+8)],[c0.ptr(ib+0x10),c0.ptr(ib+0x10)+2*c0.u32(ib+8)])}
const arena=[];{const iv=ok.slice(5).filter((_,i)=>i%5>=3).map(x=>x);}
ok.sort((a,b)=>a[0]-b[0]);const inOk=o=>ok.some(([a,e])=>o>=a&&o<e);let bad=0,changed=0,first=-1;const A=res0.data,B=res.data;ok.push([piPtr,piPtr+16]);
// new allocations (shader clones, tables) live inside the old buffer ranges, which are already in `ok`
for(let o=0;o<res0.systemSize;o++)if(A[o]!==B[o]){changed++;if(!inOk(o)){bad++;if(first<0)first=o}}
console.log('ไบต์ที่เปลี่ยน',changed,'| นอกพื้นที่ที่อนุญาต',bad,first>=0?'(แรกที่ 0x'+first.toString(16)+')':'');assert.equal(bad,0);
// ytd for the new vehicle
const y=await buildSaYtd(txd,r.texNames),ry=parseYtd(await readResource(y.bytes));for(const n of r.texNames)assert(ry.textures.has(n.toLowerCase()),'ytd ต้องมีพื้นผิว '+n);
console.log('ok sa2yft: โมเดลผ่านทุกการตรวจ | .ytd',ry.textures.size,'พื้นผิว',(y.bytes.length/1024).toFixed(0),'KB');
writeFileSync('/tmp/conv_pos.bin',Buffer.concat(geoms.slice(0,ch.length).map(g=>Buffer.from(g.positions.buffer))));
