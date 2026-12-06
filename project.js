// Project state independent of the DOM (tested in Node). Keys address files inside nested RPFs: 'x64/vehicles.rpf>car.yft'
import {openRpf,fromFile,fromBytes,exportArchive} from './rpf.js';
import {deleteGeoms} from './edit.js';
import {parseYtd} from './ytd.js';
import {readResource} from './rpf.js';
const ext=n=>n.split('.').pop().toLowerCase();
export class Project{
 constructor(){this.root=null;this.name='';this.edits=new Map();this.derived=new Map();this.del=new Map();this.cache=new Map();this.ytds=[];this.ytdCache=new Map();this.key=null}
 async open(file,key){this.root=await openRpf(fromFile(file),{key});this.name=file.name;this.edits.clear();this.derived.clear();this.del.clear();this.cache.clear();this.ytds=[];this.ytdCache.clear();return this.root}
 async archiveOf(prefix){ // prefix '' = root, else 'a/b.rpf' or 'a/b.rpf>c.rpf'
  if(!prefix)return this.root;if(this.cache.has(prefix))return this.cache.get(prefix);
  const i=prefix.lastIndexOf('>'),parent=await this.archiveOf(i<0?'':prefix.slice(0,i)),path=i<0?prefix:prefix.slice(i+1);
  const e=parent.files.find(f=>f.path===path);if(!e)throw new Error('ไม่พบ '+prefix);const a=await parent.openNested(e);this.cache.set(prefix,a);return a}
 async baseBytes(fullKey){const i=fullKey.lastIndexOf('>'),arc=await this.archiveOf(i<0?'':fullKey.slice(0,i)),path=i<0?fullKey:fullKey.slice(i+1);
  if(this.edits.has(fullKey))return this.edits.get(fullKey);const e=arc.files.find(f=>f.path===path);if(!e)throw new Error('ไม่พบ '+fullKey);return arc.extract(e)}
 async extract(fullKey){return this.derived.get(fullKey)??this.baseBytes(fullKey)}
 async hiSibling(key){const i=key.lastIndexOf('>'),pre=key.slice(0,i+1),name=key.slice(i+1),sn=/_hi\.yft$/i.test(name)?name.replace(/_hi\.yft$/i,'.yft'):name.replace(/\.yft$/i,'_hi.yft');
  const arc=await this.archiveOf(i<0?'':key.slice(0,i));return arc.files.some(f=>f.path===sn)?pre+sn:null}
 // del: Map key -> Set(geometry index). Rebuilds derived files from the base files every time (so undo before saving works).
 async applyDeletions(del){this.derived.clear();const report=[];
  for(const [key,set] of del){if(!set.size)continue;const main=await deleteGeoms(await this.baseBytes(key),set);this.derived.set(key,main.bytes);report.push({key,removed:main.removed,total:main.total});
   const sib=await this.hiSibling(key);if(sib&&!del.has(sib)){const r=await deleteGeoms(await this.baseBytes(sib),set);if(r.total===main.total){this.derived.set(sib,r.bytes);report.push({key:sib,removed:r.removed,total:r.total})}else report.push({key:sib,skipped:'จำนวนชิ้นไม่ตรงกับไฟล์หลัก'})}}
  return report}
 async scanModels(prefix='',arc=this.root,out=[],onProgress=()=>{}){
  for(const e of arc.files){const k=prefix+e.path,x=ext(e.name);
   if(x==='yft')out.push({key:k,name:e.name,where:prefix.slice(0,-1).replace(/>/g,' › ')||'(ราก)',size:e.size||e.usize,hi:/_hi\./i.test(e.name)});
   else if(x==='ytd'){if(!this.ytds.includes(k))this.ytds.push(k)}
   else if(x==='rpf'&&(e.usize||e.size)>4096){onProgress(k);try{await this.scanModels(k+'>',await this.archiveOf(k),out,onProgress)}catch{}}}
  return out.sort((a,b)=>a.hi-b.hi||b.size-a.size)}
 // async name -> {width,height,rgba}|null ; searches .ytd files, best match for the model first (same base name, then same archive)
 async textureProvider(key){const i=key.lastIndexOf('>'),pre=key.slice(0,i+1),base=key.slice(i+1).replace(/(_hi)?\.yft$/i,'').toLowerCase();
  const sc=k=>{const j=k.lastIndexOf('>');return (k.slice(j+1).replace(/\.ytd$/i,'').toLowerCase()===base?2:0)+(k.slice(0,j+1)===pre?1:0)};const order=[...this.ytds].sort((a,b)=>sc(b)-sc(a)),cache=new Map();
  return async name=>{const n=String(name).toLowerCase();if(cache.has(n))return cache.get(n);let found=null;
   for(const k of order){let y=this.ytdCache.get(k);if(!y){try{y=parseYtd(await readResource(await this.extract(k)))}catch{y={decode:()=>null}}this.ytdCache.set(k,y)}found=y.decode(name);if(found)break}cache.set(n,found);return found}}
 replace(key,bytes){this.edits.set(key,bytes)} dropEdit(key){this.edits.delete(key)}
 async exportBytes(){return exportArchive(this.root,new Map([...this.edits,...this.derived]))}}
