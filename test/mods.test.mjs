// DLC=/path/dlc.rpf node test/mods.test.mjs : every .yft found in nested RPFs must parse, with all vertices inside the file's own bounds
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseFragment} from '../yft.js';
if(!process.env.DLC){console.log('skip mods (ตั้ง DLC=ไฟล์.rpf)');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);const list=await p.scanModels();let n=0;
for(const m of list){const fr=parseFragment(await readResource(await p.extract(m.key)));let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9],g=0;
 for(const md of fr.lods.high)for(const geo of md.geoms){g++;for(let v=0;v<geo.vertexCount;v++)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],geo.positions[3*v+k]);mx[k]=Math.max(mx[k],geo.positions[3*v+k])}}
 for(let k=0;k<3;k++){assert(Math.abs(mn[k]-fr.bounds.min[k])<2e-3,m.name+' min');assert(Math.abs(mx[k]-fr.bounds.max[k])<2e-3,m.name+' max')}n++}
console.log('ok mods:',n,'ไฟล์ YFT อ่านได้ทั้งหมด และตำแหน่งตรงกับ bounds');
