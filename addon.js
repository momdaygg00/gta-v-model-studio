/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// Assemble a GTA V add-on vehicle pack (dlc.rpf) from the opened donor pack: the donor vehicle is replaced by the converted model and renamed everywhere.
import {exportArchive} from './rpf.js';
import {withVehicleName} from './gxt2.js';
export const safeModelName=s=>String(s||'').toLowerCase().replace(/\.\w+$/,'').replace(/[^a-z0-9_]+/g,'').replace(/^[0-9_]+/,'').slice(0,20)||'momday1';
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export async function buildAddonPack(project,{baseKey,newName,yft,hi,ytd,displayName}){
 const N=safeModelName(newName),i=baseKey.lastIndexOf('>'),dir=baseKey.slice(0,i+1),B=baseKey.slice(i+1).replace(/\.yft$/i,'');
 if(!project.root)throw new Error('ยังไม่ได้เปิด dlc.rpf ของรถฐาน');if(N.toLowerCase()===B.toLowerCase())throw new Error('ชื่อรถใหม่ต้องไม่ซ้ำกับรถฐาน ('+B+')');
 const arc=await project.archiveOf(dir.slice(0,-1)),has=p=>arc.files.some(f=>f.path.toLowerCase()===p.toLowerCase()),real=p=>arc.files.find(f=>f.path.toLowerCase()===p.toLowerCase()).path;
 const edits=new Map();
 edits.set(baseKey,null);if(has(B+'_hi.yft'))edits.set(dir+real(B+'_hi.yft'),null);if(has(B+'.ytd'))edits.set(dir+real(B+'.ytd'),null);
 edits.set(dir+N+'.yft',yft);if(hi)edits.set(dir+N+'_hi.yft',hi);edits.set(dir+N+'.ytd',ytd);
 const removed=[];for(const f of project.root.files)if(/mods\.rpf$/i.test(f.path)&&f.path.toLowerCase().includes(B.toLowerCase())){edits.set(f.path,null);removed.push(f.path)}
 const re=new RegExp(esc(B),'gi'),ren=s=>s.replace(re,m=>m===m.toUpperCase()&&m!==m.toLowerCase()?N.toUpperCase():m===m.toLowerCase()?N.toLowerCase():N),dec=new TextDecoder(),enc=new TextEncoder(),touched=[];
 for(const f of project.root.files){if(!/\.(xml|meta)$/i.test(f.path)||/\/lang\//i.test(f.path))continue;let t=dec.decode(await project.baseBytes(f.path)),o=t;
  t=t.replace(/<Item>\s*<filename>[^<]*mods\.rpf<\/filename>[\s\S]*?<\/Item>\s*/gi,'').replace(/<Item>[^<]*mods\.rpf<\/Item>\s*/gi,'');
  if(/carvariations\.meta$/i.test(f.path))t=t.replace(/<kits>[\s\S]*?<\/kits>/gi,'<kits />');
  t=ren(t);if(t!==o){edits.set(f.path,enc.encode(t));touched.push(f.path)}}
 // in-game name: every language's global.gxt2 gets a label for the new model name (the typed name, as typed)
 const named=[],dn=/^[\x20-\x7E]+$/.test(String(displayName||'').trim())&&String(displayName||'').trim()?String(displayName).trim():N;for(const l of project.root.files){if(!/\/lang\/[^/]*\.rpf$/i.test(l.path))continue;try{const a=await project.archiveOf(l.path);for(const f of a.files)if(/global\.gxt2$/i.test(f.path)){const u=await project.baseBytes(l.path+'>'+f.path);edits.set(l.path+'>'+f.path,withVehicleName(u,N,dn));named.push(l.path)}}catch{}}
 const bytes=await exportArchive(project.root,edits);
 return{bytes,info:{baseName:B,newName:N,dir:dir.slice(0,-1)||'(ราก)',removedMods:removed,editedText:touched,hasHi:!!hi,gxt2:named.length}}}
