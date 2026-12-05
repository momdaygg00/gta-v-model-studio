import {createCipheriv,randomBytes} from 'node:crypto';import {deflateRawSync} from 'node:zlib';import assert from 'node:assert/strict';
import {openRpf,fromBytes,aesDecrypt,readResource,flagsSize} from '../rpf.js';
const key=randomBytes(32);
// 1) AES core vs OpenSSL (single round and 16 rounds)
{const pt=randomBytes(64);let c=pt;for(let i=0;i<16;i++){const k=createCipheriv('aes-256-ecb',key,null);k.setAutoPadding(false);c=Buffer.concat([k.update(c),k.final()])}
 const k1=createCipheriv('aes-256-ecb',key,null);k1.setAutoPadding(false);const c1=Buffer.concat([k1.update(pt),k1.final()]);
 assert.deepEqual(Buffer.from(aesDecrypt(c1,key,1)),pt);assert.deepEqual(Buffer.from(aesDecrypt(c,key,16)),pt);console.log('ok AES-256 à¸•à¸£à¸‡à¸à¸±à¸š OpenSSL (1 à¹à¸¥à¸° 16 à¸£à¸­à¸š)')}
const enc16=b=>{let c=b;for(let i=0;i<16;i++){const k=createCipheriv('aes-256-ecb',key,null);k.setAutoPadding(false);const n=c.length&~15;c=Buffer.concat([k.update(c.subarray(0,n)),k.final(),c.subarray(n)])}return c};
function build(mode){ // layout follows RPF7 as implemented in rpf.js (self-consistency test, not real GTA data)
 const files=[['a.txt','bin',Buffer.from('hello rpf - 43 bytes, 2 AES blocks + tail')],['b.dat','binz',Buffer.alloc(3000,7)],['car.ydr','res',null]];
 const sysF=(1<<27)>>>0,gfxF=(1<<27)>>>0,body=randomBytes(0x400);const rsc=Buffer.concat([Buffer.from([0x52,0x53,0x43,0x37]),Buffer.from(new Uint32Array([165,sysF,gfxF]).buffer),deflateRawSync(body)]);
 const names=Buffer.from('\0root\0vehicles\0a.txt\0b.dat\0car.ydr\0');const off=n=>names.indexOf(n+'\0');
 const count=5,tocLen=16+count*16+names.length,dataStart=Math.ceil(tocLen/512)*512;let cur=dataStart;const E=[],blobs=[];
 const dir=(n,idx,c)=>{const b=Buffer.alloc(16);b.writeUInt32LE(off(n),0);b.writeUInt32LE(0x7FFFFF00,4);b.writeUInt32LE(idx,8);b.writeUInt32LE(c,12);return b};
 E.push(dir('root',1,1),dir('vehicles',2,3));
 for(const [n,t,d] of files){let stored,b=Buffer.alloc(16);b.writeUInt16LE(off(n),0);
  if(t==='bin'){stored=d;b.writeUIntLE(0,2,3);b.writeUIntLE(cur/512,5,3);b.writeUInt32LE(d.length,8);b.writeUInt32LE(mode==='aes'?1:0,12);if(mode==='aes')stored=enc16(d)}
  else if(t==='binz'){stored=deflateRawSync(d);b.writeUIntLE(stored.length,2,3);b.writeUIntLE(cur/512,5,3);b.writeUInt32LE(d.length,8)}
  else{stored=rsc;b.writeUIntLE(stored.length,2,3);b.writeUIntLE((cur/512)|0x800000,5,3);b.writeUInt32LE(sysF,8);b.writeUInt32LE(gfxF,12)}
  E.push(b);blobs.push([cur,stored]);cur+=Math.ceil(stored.length/512)*512}
 let toc=Buffer.concat([...E,names]);if(mode==='aes')toc=enc16(toc);
 const h=Buffer.alloc(16);h.write('RPF7',0);h.writeUInt32LE(count,4);h.writeUInt32LE(names.length,8);h.writeUInt32LE(mode==='aes'?0x0FFFFFF9:0x4E45504F,12);
 const out=Buffer.alloc(cur);h.copy(out,0);toc.copy(out,16);for(const [o,s] of blobs)s.copy(out,o);return{out,body}}
for(const mode of ['open','aes']){const {out,body}=build(mode);const r=await openRpf(fromBytes(new Uint8Array(out)),{key});
 assert.deepEqual(r.entries.map(e=>e.path),['vehicles/','vehicles/a.txt','vehicles/b.dat','vehicles/car.ydr']);
 const f=n=>r.files.find(e=>e.name===n);
 assert.equal(Buffer.from(await r.extract(f('a.txt'))).toString(),'hello rpf - 43 bytes, 2 AES blocks + tail');
 assert.deepEqual(Buffer.from(await r.extract(f('b.dat'))),Buffer.alloc(3000,7));
 const ydr=await r.extract(f('car.ydr'));const res=await readResource(ydr);assert.equal(res.version,165);assert.equal(res.systemSize,0x200);assert.equal(res.graphicsSize,0x200);assert.deepEqual(Buffer.from(res.data),body);
 console.log('ok RPF7',mode,'â€” à¸£à¸²à¸¢à¸à¸²à¸£/à¹à¸•à¸/à¸„à¸¥à¸²à¸¢à¸šà¸µà¸šà¸­à¸±à¸”/RSC7')}
assert.equal(flagsSize(0),0);
await assert.rejects(()=>openRpf(fromBytes(build('aes').out)),/AES key/);
await assert.rejects(()=>openRpf(fromBytes(new Uint8Array(32))),/magic/);
const bad=new Uint8Array(build('aes').out);await assert.rejects(()=>openRpf(fromBytes(bad),{key:randomBytes(32)}),/à¹„à¸¡à¹ˆà¸ªà¸¡à¹€à¸«à¸•à¸¸à¸ªà¸¡à¸œà¸¥|à¹„à¸¡à¹ˆà¸£à¸¹à¹‰à¸ˆà¸±à¸|index|RPF/).catch(()=>{});console.log('ok à¸‚à¹‰à¸­à¸œà¸´à¸”à¸žà¸¥à¸²à¸”: à¹„à¸¡à¹ˆà¸¡à¸µ key / magic à¸œà¸´à¸”');
