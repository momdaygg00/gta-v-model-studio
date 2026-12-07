/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// Project state independent of the DOM (tested in Node). Keys address files inside nested RPFs: 'x64/vehicles.rpf>car.yft'
import {openRpf,fromFile,fromBytes,exportArchive,sniff,shifted} from './rpf.js';
import {deleteGeoms} from './edit.js';
import {parseYtd} from './ytd.js';
import {readResource} from './rpf.js';
import {bakeYtd} from './paint.js';
import {parseKits,variationKits,registerParts} from './modkit.js';
const ext=n=>n.split('.').pop().toLowerCase();
export class Project{
 constructor(){this.scanLog=[];this.root=null;this.name='';this.edits=new Map();this.derived=new Map();this.del=new Map();this.cache=new Map();this.ytds=[];this.ytdCache=new Map();this.extraYtd=new Map();this.key=null;this.pendingMods=new Map()}
 async open(file,key){const rd=fromFile(file);try{this.root=await openRpf(rd,{key})}catch(e){if(!/magic/.test(e.message))throw e;const s=await sniff(rd);
  if(s.rpf7At>0){try{this.root=await openRpf(shifted(rd,s.rpf7At),{key})}catch{throw e}}else throw new Error(`${e.message}\nชนิดที่ตรวจพบ: ${s.kind}\nขนาด: ${s.size} ไบต์\n32 ไบต์แรก: ${s.hex}`)}
  this.scanLog=[];this.name=file.name;this.edits.clear();this.pendingMods.clear();this.derived.clear();this.del.clear();this.cache.clear();this.ytds=[...this.extraYtd.keys()];this.ytdCache.clear();return this.root}
 async archiveOf(prefix){ // prefix '' = root, else 'a/b.rpf' or 'a/b.rpf>c.rpf'
  if(!prefix)return this.root;if(this.cache.has(prefix))return this.cache.get(prefix);
  const i=prefix.lastIndexOf('>'),parent=await this.archiveOf(i<0?'':prefix.slice(0,i)),path=i<0?prefix:prefix.slice(i+1);
  const e=parent.files.find(f=>f.path===path);if(!e)throw new Error('ไม่พบ '+prefix);const a=await parent.openNested(e);this.cache.set(prefix,a);return a}
 async baseBytes(fullKey){const i=fullKey.lastIndexOf('>'),arc=await this.archiveOf(i<0?'':fullKey.slice(0,i)),path=i<0?fullKey:fullKey.slice(i+1);
  if(this.edits.has(fullKey)){const v=this.edits.get(fullKey);if(v===null)throw new Error('ไฟล์นี้ถูกลบออกจากแพ็กแล้ว (กู้คืนได้ที่แท็บบันทึก)');return v}const e=arc.files.find(f=>f.path===path);if(!e)throw new Error('ไม่พบ '+fullKey);return arc.extract(e)}
 async extract(fullKey){if(fullKey.startsWith('extra:'))return this.extraYtd.get(fullKey);return this.derived.get(fullKey)??this.baseBytes(fullKey)}
 addExtraYtd(name,bytes){const k='extra:'+name;this.extraYtd.set(k,bytes);this.ytdCache.delete(k);if(!this.ytds.includes(k))this.ytds.push(k);return k}
 async hiSibling(key){const i=key.lastIndexOf('>'),pre=key.slice(0,i+1),name=key.slice(i+1),sn=/_hi\.yft$/i.test(name)?name.replace(/_hi\.yft$/i,'.yft'):name.replace(/\.yft$/i,'_hi.yft');
  const arc=await this.archiveOf(i<0?'':key.slice(0,i));return arc.files.some(f=>f.path===sn)?pre+sn:null}
 // del: Map key -> Set(geometry index). Rebuilds derived files from the base files every time (so undo before saving works).
 async applyDeletions(del){this.derived.clear();const report=[];
  for(const [key,set] of del){if(!set.size||this.isRemoved(key))continue;const main=await deleteGeoms(await this.baseBytes(key),set);this.derived.set(key,main.bytes);report.push({key,removed:main.removed,total:main.total});
   const sib=await this.hiSibling(key);if(sib&&!del.has(sib)&&!this.isRemoved(sib)){const r=await deleteGeoms(await this.baseBytes(sib),set);if(r.total===main.total){this.derived.set(sib,r.bytes);report.push({key:sib,removed:r.removed,total:r.total})}else report.push({key:sib,skipped:'จำนวนชิ้นไม่ตรงกับไฟล์หลัก'})}}
  return report}
 async scanModels(prefix='',arc=this.root,out=[],onProgress=()=>{}){
  for(const e of arc.files){const k=prefix+e.path,x=ext(e.name);
   if(x==='yft'||x==='ydr'||x==='ydd')out.push({key:k,name:e.name,kind:x,where:prefix.slice(0,-1).replace(/>/g,' › ')||'(ราก)',size:e.size||e.usize,hi:/_hi\./i.test(e.name)});
   else if(x==='ytd'){if(!this.ytds.includes(k))this.ytds.push(k)}
   else if(x==='rpf'&&(e.usize||e.size)>4096){onProgress(k);try{await this.scanModels(k+'>',await this.archiveOf(k),out,onProgress)}catch(err){this.scanLog.push({path:k,reason:err.message.split('\n')[0]})}}}
  const rk={yft:0,ydd:1,ydr:2};return out.sort((a,b)=>a.hi-b.hi||rk[a.kind]-rk[b.kind]||b.size-a.size)}
 // async name -> {width,height,rgba}|null ; searches .ytd files, best match for the model first (same base name, then same archive)
 async textureProvider(key){const i=key.lastIndexOf('>'),pre=key.slice(0,i+1),base=key.slice(i+1).replace(/(_hi)?\.yft$/i,'').toLowerCase();this.texMisses=new Map();
  const sc=k=>{if(k.startsWith('extra:'))return -1;const j=k.lastIndexOf('>');return (k.slice(j+1).replace(/\.ytd$/i,'').toLowerCase()===base?2:0)+(k.slice(0,j+1)===pre?1:0)};const order=[...this.ytds].sort((a,b)=>sc(b)-sc(a)),cache=new Map(),misses=this.texMisses;
  return async name=>{const n=String(name).toLowerCase();if(cache.has(n))return cache.get(n);let found=null,fmt=null;
   for(const k of order){let y=this.ytdCache.get(k);if(!y||y.stale){try{y=parseYtd(await readResource(await this.extract(k)))}catch{y={decode:()=>null,textures:new Map()}}this.ytdCache.set(k,y)}
    found=y.decode(name);if(found){found.src=k;break}const ent=y.textures?.get(n);if(ent)fmt=ent.format}
   if(!found)misses.set(name,fmt?'รูปแบบพื้นผิว '+fmt+' ยังไม่รองรับ':'ไม่พบในไฟล์ .ytd ของแพ็กนี้');cache.set(n,found);return found}}
 replace(key,bytes){this.edits.set(key,bytes)} remove(key){this.edits.set(key,null)} isRemoved(key){return this.edits.get(key)===null}
 async applyAll(del,tex,mainKey){const d=await this.applyDeletions(del),t=[];for(const [k,m] of (tex||[])){if(this.isRemoved(k)||k.startsWith('extra:'))continue;const r=await bakeYtd(await this.baseBytes(k),m);this.derived.set(k,r.bytes);t.push({key:k,report:r.report})}return{del:d,tex:t,mods:await this.applyModReg(mainKey)}}
 isNew(key){const i=key.lastIndexOf('>');const pre=i<0?'':key.slice(0,i);const arc=pre?this.cache.get(pre):this.root;return !arc||!arc.files.some(f=>f.path===key.slice(i+1))} dropEdit(key){this.edits.delete(key);this.pendingMods.delete(key)}
 // all files called `name` (e.g. carcols.meta) in the pack, nested RPFs included, plus files added this session
 async findMeta(name){const out=[],walk=async(arc,prefix)=>{for(const e of arc.files){const k=prefix+e.path;if(e.name.toLowerCase()===name)out.push(k);else if(ext(e.name)==='rpf'&&(e.usize||e.size)>4096){try{await walk(await this.archiveOf(k),k+'>')}catch{}}}};
  await walk(this.root,'');for(const [k,v] of this.edits)if(v&&k.split(/[>\/]/).pop().toLowerCase()===name&&!out.includes(k))out.push(k);return out.filter(k=>!this.isRemoved(k))}
 // modkit used by the vehicle `mainKey` (found through carvariations.meta -> carcols.meta); null when it cannot be determined safely
 async modkitInfo(mainKey){const base=mainKey.split(/[>\/]/).pop().replace(/(_hi)?\.(yft|ydr|ydd)$/i,''),dec=new TextDecoder('utf-8',{ignoreBOM:true}),get=async k=>dec.decode(await this.baseBytes(k));
  const want=[];for(const k of await this.findMeta('carvariations.meta')){try{want.push(...variationKits(await get(k),base))}catch{}}
  const cands=[];for(const k of await this.findMeta('carcols.meta')){let text;try{text=await get(k)}catch{continue}
   for(const kit of parseKits(text)){if(!kit.ok||!kit.mods.length)continue;if(want.length&&!want.includes(kit.name))continue;cands.push({key:k,text,kit:kit.name,mods:kit.mods.map(m=>({modelName:m.modelName,type:m.type}))})}}
  if(!cands.length||(!want.length&&cands.length>1))return null;return cands.sort((a,b)=>b.mods.length-a.mods.length)[0]}
 // at save time: every new .yft queued in pendingMods (and still in the pack) becomes an extra option of the vehicle's modkit in carcols.meta
 async applyModReg(mainKey){const pend=[...this.pendingMods].filter(([k])=>this.edits.get(k)&&!this.isRemoved(k));if(!pend.length)return[];
  if(!mainKey)return[{name:'(อะไหล่ใหม่)',skipped:'ยังไม่ได้เปิดรถหลัก จึงลงทะเบียนใน carcols.meta ไม่ได้'}];
  const info=await this.modkitInfo(mainKey);if(!info)return[{name:'(อะไหล่ใหม่)',skipped:'ไม่พบ modkit ของรถนี้ใน carcols.meta/carvariations.meta จึงลงทะเบียนไม่ได้'}];
  const r=registerParts(info.text,info.kit,pend.map(([k,o])=>({name:k.split(/[>\/]/).pop().replace(/\.yft$/i,''),tmpl:o.tmpl||''})));
  if(r.report.some(x=>x.tmpl))this.derived.set(info.key,new TextEncoder().encode(r.text));return r.report.map(x=>({...x,file:info.key}))}
 async exportBytes(){return exportArchive(this.root,new Map([...this.edits,...this.derived]))}}
