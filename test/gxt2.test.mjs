import assert from 'node:assert/strict';import {buildGxt2,parseGxt2,withVehicleName} from '../gxt2.js';import {joaat} from '../yft.js';
const e=[[joaat('honda'),'Honda'],[joaat('bmw'),'BMW']];const u=withVehicleName(buildGxt2(e),'nrg500','NRG 500');const p=parseGxt2(u);
assert.equal(p.length,3);assert.equal(p.find(x=>x[0]===joaat('nrg500'))[1],'NRG 500');for(let i=1;i<p.length;i++)assert(p[i][0]>p[i-1][0],'sorted');
assert.equal(new DataView(u.buffer).getUint32(8+8*3+4,true),u.length,'size field');console.log('ok gxt2');
