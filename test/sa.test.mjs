// DFF=/path/x.dff TXD=/path/x.txd node test/sa.test.mjs : GTA SA model + textures must parse and be self-consistent
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {parseDff,parseTxd,transformPoint} from '../rw.js';
if(!process.env.DFF||!process.env.TXD){console.log('skip sa (ตั้ง DFF= และ TXD=)');process.exit(0)}
const t0=Date.now();const txd=parseTxd(new Uint8Array(readFileSync(process.env.TXD)));console.log('TXD',txd.length,'พื้นผิว',txd.map(t=>t.name+':'+t.width+'x'+t.height).join(' '));
for(const t of txd)assert.equal(t.rgba.length,t.width*t.height*4,t.name);
const dff=parseDff(new Uint8Array(readFileSync(process.env.DFF)));console.log('DFF ver 0x'+dff.version.toString(16),'frames',dff.frames.length,'geoms',dff.geometries.length,'atomics',dff.atomics.length);
let verts=0,tris=0,bad=0,badFrame=0;const names=new Set(txd.map(t=>t.name.toLowerCase())),missing=new Set(),used=new Set();
for(const g of dff.geometries){verts+=g.vertexCount;tris+=g.triangleCount;assert(g.positions&&g.positions.length===g.vertexCount*3);for(let i=0;i<g.tri.length;i+=4){if(g.tri[i]>=g.vertexCount||g.tri[i+1]>=g.vertexCount||g.tri[i+2]>=g.vertexCount)bad++;if(g.tri[i+3]>=g.materials.length)badFrame++}
 for(const m of g.materials)if(m.texture){used.add(m.texture.toLowerCase());if(!names.has(m.texture.toLowerCase()))missing.add(m.texture)}}
console.log('รวมจุดยอด',verts,'สามเหลี่ยม',tris,'| ดัชนีเกินช่วง',bad,'| วัสดุเกินช่วง',badFrame,'| พื้นผิวที่ใช้',[...used].join(','),'| ขาด',[...missing].join(',')||'-');
assert.equal(bad,0);assert.equal(badFrame,0);
const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];let placed=0;for(const a of dff.atomics){const g=dff.geometries[a.geometry],f=dff.frames[a.frame];if(!g||!f)continue;placed++;for(let i=0;i<g.vertexCount;i+=3){const p=transformPoint(f.world,g.positions[3*i],g.positions[3*i+1],g.positions[3*i+2]);for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],p[k]);mx[k]=Math.max(mx[k],p[k])}}}
console.log('วางชิ้น',placed,'ขอบเขต (ม.) min',mn.map(x=>+x.toFixed(2)),'max',mx.map(x=>+x.toFixed(2)),'ใช้เวลา',Date.now()-t0,'ms');
console.log('ชื่อเฟรมตัวอย่าง:',dff.frames.slice(0,40).map(f=>f.name).join(', '));
