// DLC=/path/dlc.rpf [DFF=.. TXD=..] node test/ytdbuild.test.mjs
// A: rebuild the real .ytd from its own textures and compare with the original (structure + pixels).  B: convert a GTA SA .txd.
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseYtd,decodeTexture} from '../ytd.js';import {joaat} from '../yft.js';import {buildYtd,levelBytes,txdToYtdTextures} from '../ytdwrite.js';import {parseTxd} from '../rw.js';
const fsz=f=>{const ss=f&15,t=((f>>27)&1)+(((f>>26)&1)<<1)+(((f>>25)&1)<<2)+(((f>>24)&1)<<3)+(((f>>17)&0x7F)<<4)+(((f>>11)&0x3F)<<5)+(((f>>7)&15)<<6)+(((f>>5)&3)<<7)+(((f>>4)&1)<<8);return(0x200<<ss)*t};
const structs=res=>{const d=res.data,dv=new DataView(d.buffer,d.byteOffset,d.byteLength),arr=dv.getUint32(0x30,true)&0xFFFFFFF,n=dv.getUint16(0x38,true),m=new Map();
 for(let i=0;i<n;i++){const so=dv.getUint32(arr+8*i,true)&0xFFFFFFF,nm=dv.getUint32(so+0x28,true)&0xFFFFFFF;let e=nm;while(d[e])e++;m.set(new TextDecoder().decode(d.subarray(nm,e)).toLowerCase(),d.slice(so,so+0x90))}return m};
function checkBuilt(res,list,label){const hdr=new DataView(res.data.buffer,res.data.byteOffset);const sf=hdr.getUint32?0:0;
 assert.equal(res.version,13);assert.equal(res.systemSize,fsz(res.sysFlags));assert.equal(res.graphicsSize,fsz(res.gfxFlags));assert.equal(res.sysFlags>>>28,0);assert.equal(res.gfxFlags>>>28,0xD);
 const y=parseYtd(res);assert.equal(y.textures.size,list.length,label+' จำนวนพื้นผิว');
 const dv=new DataView(res.data.buffer,res.data.byteOffset,res.data.byteLength),hp=dv.getUint32(0x20,true)&0xFFFFFFF,n=dv.getUint16(0x28,true),hs=[...Array(n)].map((_,i)=>dv.getUint32(hp+4*i,true));
 assert.deepEqual(hs,[...hs].sort((a,b)=>a-b),label+' hash ต้องเรียงจากน้อยไปมาก');
 const P=res.graphicsSize/(res.gfxFlags>>>17&0x7F);return{y,P}}
if(process.env.DLC){
 const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);await p.scanModels();const real=await readResource(await p.extract(p.ytds[0])),ry=parseYtd(real),rs=structs(real);
 const inputs=[];for(const t of ry.textures.values()){if(t.data<0)continue;const lv=[];let o=t.data;for(let l=0;l<t.levels;l++){const sz=levelBytes(t.format,Math.max(1,t.width>>l),Math.max(1,t.height>>l));lv.push(real.data.slice(o,o+sz));o+=sz}inputs.push({name:t.name,width:t.width,height:t.height,format:t.format,levels:lv})}
 const r=await buildYtd(inputs),res=await readResource(r.bytes),{y,P}=checkBuilt(res,inputs,'A'),ns=structs(res);
 for(const t of inputs){const k=t.name.toLowerCase(),a=rs.get(k),c=ns.get(k);assert(a&&c,k);const A=Buffer.from(a),C=Buffer.from(c);A.fill(0,0x28,0x30);C.fill(0,0x28,0x30);A.fill(0,0x70,0x78);C.fill(0,0x70,0x78);
  assert.equal(Buffer.compare(A,C),0,'โครงสร้าง texture '+t.name+' ต้องเหมือนไฟล์จริง (ยกเว้นตัวชี้)');
  const x=ry.textures.get(k),z=y.textures.get(k);assert.equal(Buffer.compare(Buffer.from(decodeTexture(real.data,x).rgba),Buffer.from(decodeTexture(res.data,z).rgba)),0,k+' พิกเซลต้องเท่ากัน');
  const sz=t.levels.reduce((s,l)=>s+l.length,0),al=Math.ceil(sz/4096)*4096;assert((z.data-res.systemSize)%P+al<=P,k+' ต้องอยู่ในหน้าเดียว')}
 console.log('ok A: สร้าง .ytd เดิมใหม่จากพื้นผิวของมัน',inputs.length,'อัน — โครงสร้างทุกช่องตรงกับไฟล์จริง พิกเซลเท่ากัน hash เรียงถูก flags/หน้าถูก ขนาดบีบอัด',(r.bytes.length/1048576).toFixed(2),'MB (ต้นฉบับ',((await p.extract(p.ytds[0])).length/1048576).toFixed(2),'MB)')}
if(process.env.TXD){
 const txd=parseTxd(new Uint8Array(readFileSync(process.env.TXD))),inputs=txdToYtdTextures(txd),r=await buildYtd(inputs),res=await readResource(r.bytes),{y}=checkBuilt(res,inputs,'B');
 for(const t of txd){const z=y.textures.get(t.name.toLowerCase());assert(z,t.name);assert.equal(z.width,t.width);assert.equal(z.height,t.height);assert.equal(z.levels,t.levels.length);const got=decodeTexture(res.data,z);assert.equal(Buffer.compare(Buffer.from(got.rgba),Buffer.from(t.rgba)),0,t.name+' พิกเซลต้องตรง TXD')}
 console.log('ok B: แปลง TXD',txd.length,'พื้นผิว →',(r.bytes.length/1024).toFixed(0),'KB ('+r.stats.graphicsSize/1048576+' MB ก่อนบีบ) อ่านกลับพิกเซลตรงทุกภาพ')}
