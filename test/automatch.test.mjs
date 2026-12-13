// pictures instead of a .txd: automatic picture↔texture-name matching, and the merged "txd" works in buildSaYtd like a real one
import assert from 'node:assert/strict';import {autoMatchImages,mergeTxd,imagesToTxd} from '../sa2yft.js';
const im=(name,w=8,h=8)=>({name,w,h,rgba:new Uint8Array(w*h*4).fill(200)});
const names=['9','mesinb','kuy7','caliper','bwheel11','562312','body_main'];
// exact (case / extension / punctuation ignored), similar, and a leftover pair
let r=autoMatchImages(names,[im('Caliper.PNG'),im('bwheel-11'),im('kuy7_big'),im('body main'),im('zzz')]);
const m=Object.fromEntries(r.matched.map(x=>[x.tex,x.how]));console.log(JSON.stringify(m));
assert.equal(m.caliper,'ชื่อตรงกัน');assert.equal(m.bwheel11,'ชื่อตรงกัน');assert.equal(m.body_main,'ชื่อตรงกัน');assert.equal(m.kuy7,'ชื่อใกล้เคียง');
assert.deepEqual(r.unmatchedImg,['zzz']);assert(r.unmatchedTex.includes('mesinb')&&r.unmatchedTex.includes('9'));
assert.deepEqual(r.images.map(i=>i.name).sort(),['bwheel11','body_main','caliper','kuy7'].sort());
// a .txd already has `mesinb`: not guessed for; exactly one texture + one picture left → paired
r=autoMatchImages(['a1','mesinb','zz'],[im('foo'),im('bar')],new Set(['mesinb']));assert.equal(r.matched.length,0,'two textures left for two pictures: no guessing');
r=autoMatchImages(['mesinb','zzqq'],[im('foo')],new Set(['mesinb']));assert.equal(r.matched[0].tex,'zzqq');assert.equal(r.matched[0].how,'เหลือคู่เดียว');
// merge: a picture replaces a txd texture of the same name; shape like parseTxd output
const t=mergeTxd([{name:'caliper',width:4,height:4,format:null,levels:[],rgba:new Uint8Array(64)},{name:'keep',width:4,height:4,format:null,levels:[],rgba:new Uint8Array(64)}],[im('caliper',16,16)]);
assert.equal(t.length,2);assert.equal(t.find(x=>x.name==='caliper').width,16);console.log('ok merge', imagesToTxd([im('x',2,2)])[0].depth);
console.log('ok automatch');
