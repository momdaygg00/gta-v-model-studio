// Needs a real extracted .yft: YFT=/path/to/wave125s_mds.yft node test/yft.test.mjs  (skipped if not set)
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {readResource} from '../rpf.js';import {parseFragment} from '../yft.js';
if(!process.env.YFT){console.log('skip yft (ตั้ง YFT=ไฟล์.yft เพื่อทดสอบ)');process.exit(0)}
const fr=parseFragment(await readResource(new Uint8Array(readFileSync(process.env.YFT))));const lod=fr.lods.high;let n=0;
const mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
for(const m of lod)for(const g of m.geoms){n++;for(const i of g.indices)assert(i<g.vertexCount,'index เกินจำนวนจุดยอด');for(let v=0;v<g.vertexCount;v++)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],g.positions[3*v+k]);mx[k]=Math.max(mx[k],g.positions[3*v+k])}}
assert(n>0);for(let k=0;k<3;k++){assert(Math.abs(mn[k]-fr.bounds.min[k])<1e-3,'min ไม่ตรง bounds');assert(Math.abs(mx[k]-fr.bounds.max[k])<1e-3,'max ไม่ตรง bounds')}
console.log('ok YFT:',n,'ชิ้น, ตำแหน่งจุดยอดตรงกับ bounds ของไฟล์, index ไม่เกินช่วง');
