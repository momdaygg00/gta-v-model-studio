// DLC=dlc.rpf DFF=x.dff TXD=x.txd node test/ytdfill.test.mjs : the converted .ytd is the donor's own dictionary with the new textures dropped into its slots
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseDff,parseTxd} from '../rw.js';import {parseYtd,decodeTexture} from '../ytd.js';import {joaat} from '../yft.js';import {prepareSa,convertToYft,buildSaYtd} from '../sa2yft.js';
if(!process.env.DLC||!process.env.DFF||!process.env.TXD){console.log('skip ytdfill');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);const KEY=process.env.KEY||'x64/vehicles.rpf>wave125s_mds.yft',YK=KEY.replace(/\.yft$/,'.ytd');
const txd=parseTxd(new Uint8Array(readFileSync(process.env.TXD))),{groups}=prepareSa(parseDff(new Uint8Array(readFileSync(process.env.DFF))),txd);
const lo=await convertToYft(await p.baseBytes(KEY),groups,{maxVertices:50000}),donor=await p.baseBytes(YK),y=await buildSaYtd(txd,lo.texNames,donor);
assert(y.stats.inPlace,'in place');const A=await readResource(donor),B=await readResource(y.bytes);
assert.equal(B.sysFlags,A.sysFlags);assert.equal(B.gfxFlags,A.gfxFlags);assert.equal(B.data.length,A.data.length);
const dv=new DataView(B.data.buffer,B.data.byteOffset,B.data.length),n=dv.getUint16(0x38,true),parr=dv.getUint32(0x30,true)-0x50000000,harr=dv.getUint32(0x20,true)-0x50000000;
let prev=-1;const names=[];for(let i=0;i<n;i++){const so=dv.getUint32(parr+8*i,true)-0x50000000,np=dv.getUint32(so+0x28,true)-0x50000000;let e=np;while(B.data[e])e++;const nm=new TextDecoder().decode(B.data.subarray(np,e)),h=dv.getUint32(harr+4*i,true);assert.equal(h,joaat(nm),'hash of '+nm);assert(h>=prev,'hashes ascending');prev=h;names.push(nm.toLowerCase());assert(np>0&&np<B.systemSize&&so>0&&so<B.systemSize)}
assert.equal(new Set(names).size,n,'names unique');
for(const nm of lo.texNames)assert(names.includes(nm.toLowerCase()),'texture present: '+nm);
const tex=parseYtd(B);let ok=0;for(const nm of lo.texNames){const im=tex.decode(nm);assert(im,'decodes: '+nm);ok++}
console.log('ytd in place:',n,'slots,',y.stats.replaced,'replaced, decoded',ok,'of our textures | flags identical to donor');
console.log('ok ytdfill');
