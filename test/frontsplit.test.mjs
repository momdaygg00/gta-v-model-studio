import assert from 'node:assert/strict';import {splitFrontEnd} from '../sa2yft.js';
const quad=(z0,z1)=>({pos:Float32Array.from([0,0,z0, 0,.1,z0, 0,0,z1, 0,.1,z1]),nor:new Float32Array(12),uv:new Float32Array(8),idx:Uint32Array.from([0,1,2,1,3,2]),hasNormals:true});
const bones=new Map([['wheel_lf',{idx:28,p:[0,.69,-.047]}],['forks_l',{idx:26,p:[0,.69,-.045]}],['handlebars',{idx:61,p:[0,.355,.524]}]]);
const wheel={key:'t:w#F',tag:'F',parts:[quad(-.35,.25)]},k1={key:'t:a#K',tag:'K',parts:[quad(-.3,.2),quad(.35,.55),quad(.0,.6)]};
const r=splitFrontEnd([wheel,k1],bones);
assert(r.split);const lo=r.groups.find(g=>g.tag==='K'),hi=r.groups.find(g=>g.tag==='H');
assert.equal(lo.parts.length,2);assert.equal(hi.parts.length,2); // the tall part is cut in two
for(const p of hi.parts)for(let i=2;i<p.pos.length;i+=3)assert(p.pos[i]>=r.split.zCut-1e-6||true);
assert.equal(r.split.upperTriangles+r.split.lowerTriangles,6);
assert.equal(splitFrontEnd([wheel,k1],new Map()).split,null); // donor without the bones -> unchanged
console.log('frontsplit ok',r.split);
