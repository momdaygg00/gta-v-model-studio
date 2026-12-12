/* Momday — texture manager dialog: take a texture out as a picture, put a new picture in, make it a plain colour, or add a texture a part asks for but the pack does not have */
import {listTextures,textureRgba,replaceTexture,solidTexture,addTexture,yftTextureNames,thumbnails,listMaterials} from './texman.js';
export function initTexUI({project,$,toast,guard,saveFile,pickImage}){
 const dlg=$('#texDlg'),body=$('#texBody'),sel=$('#texYtd'),S={ytd:[],models:[],ctx:new Map(),key:null,run:0};
 const low=s=>String(s).toLowerCase(),tick=()=>new Promise(r=>setTimeout(r));
 async function walk(arc,prefix,out){for(const e of arc.files){const k=prefix+e.path,n=e.name.toLowerCase();if(/\.ytd$/.test(n))out.ytd.push(k);else if(/\.(yft|ydr|ydd)$/.test(n))out.models.push(k);else if(/\.rpf$/.test(n)&&(e.usize||e.size)>4096){try{await walk(await project.archiveOf(k),k+'>',out)}catch{}}}}
 async function scan(){const out={ytd:[],models:[]};await walk(project.root,'',out);for(const [k,v] of project.edits)if(v&&/\.ytd$/i.test(k)&&!out.ytd.includes(k))out.ytd.push(k);S.ytd=out.ytd;S.models=out.models;S.ctx=new Map()}
 // what the model of this .ytd asks for, and what the .ytd family already has — read only for the .ytd being shown (not every model of the pack)
 const baseOf=k=>k.split('>').pop().replace(/\.[a-z]+$/i,'').replace(/_hi$/i,'').toLowerCase();
 async function context(key){let c=S.ctx.get(key);if(c)return c;const base=baseOf(key);let ms=S.models.filter(m=>baseOf(m)===base);if(!ms.length)ms=S.models.slice(0,2);
  const asked=new Set(),have=new Set();for(const k of ms.slice(0,2)){try{for(const n of await yftTextureNames(await project.baseBytes(k)))asked.add(n)}catch{}}
  for(const k of S.ytd)if(k===key||baseOf(k)===base){try{for(const t of await listTextures(await project.baseBytes(k)))have.add(low(t.name))}catch{}}
  S.ctx.set(key,c={asked,have,model:ms[0]||null});return c}
 const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
 const btn=(txt,fn)=>{const b=el('button','pill2',txt);b.onclick=()=>guard('กำลังทำงาน…',fn);return b};
 async function commit(key,bytes,msg){project.replace(key,bytes);toast(msg+' — กด 💾 บันทึกเพื่อเขียนลง dlc.rpf');await render()}
 async function render(){body.textContent='';const key=S.key;if(!key){body.append(el('div','muted','ไม่พบไฟล์ .ytd ใน RPF นี้'));return}
  const bytes=await project.baseBytes(key),list=await listTextures(bytes),C=await context(key),run=++S.run;for(const t of list)C.have.add(low(t.name));
  const all=[...C.asked].filter(n=>!C.have.has(n)),generic=all.filter(n=>/^vehicle_generic|^vehshare|^std_/.test(n)),missing=all.filter(n=>!generic.includes(n));
  if(missing.length){const box=el('div','texmiss');box.append(el('b',null,'ชิ้นส่วนต้องการแต่ยังไม่มีรูป ('+missing.length+')'));for(const n of missing){const row=el('div','texrow'),nm=el('span','texname',n);row.append(nm,btn('➕ ใส่รูป',async()=>{const img=await pickImage();if(!img)return;const r=await addTexture(await project.baseBytes(key),n,img,C.asked);C.have.add(n);await commit(key,r.bytes,'เพิ่มพื้นผิว '+n)}));box.append(row)}body.append(box)}
  if(C.model){try{const mats=await listMaterials(await project.baseBytes(C.model));if(mats.length){const d=el('details','texmats'),sm=el('summary','muted','🧩 วัสดุ (shader) ของโมเดล '+C.model.split('>').pop()+' — '+mats.length+' วัสดุ');d.append(sm);
   for(const m of mats){const row=el('div','texrow'),tag=el('span','mtag',m.kind);row.append(tag,el('b',null,m.shader));if(m.textures.length){const ts=el('span','muted',' ← ');for(const n of m.textures){const b=el('button','pill2',n);b.onclick=()=>{const c=document.getElementById('tex_'+low(n));if(c){c.scrollIntoView({block:'center'});c.classList.add('flash');setTimeout(()=>c.classList.remove('flash'),1200)}else toast('“'+n+'” ไม่ได้อยู่ใน .ytd นี้ (อาจเป็นพื้นผิวกลางของเกม)')};ts.append(b)}row.append(ts)}else row.append(el('span','muted',' (ไม่มีรูป)'));d.append(row)}
   d.append(el('div','muted','เปลี่ยนรูปของวัสดุ: กดชื่อพื้นผิว แล้วใช้ปุ่มในการ์ดของมัน • เปลี่ยน shader / เพิ่มวัสดุใหม่ ยังทำในแอปนี้ไม่ได้'));body.append(d)}}catch{}}
  if(generic.length)body.append(el('div','muted','พื้นผิวกลางของเกม (มีอยู่แล้ว ไม่ต้องเพิ่ม): '+generic.length+' รายการ'));
  const thumbs=[],keep=list.slice().sort((a,b)=>(C.asked.has(low(b.name))-C.asked.has(low(a.name)))||b.capacity-a.capacity);
  for(const t of keep){const used=C.asked.has(low(t.name)),card=el('div','texcard');card.id='tex_'+low(t.name);const _unused=0,cv=el('canvas','texthumb');cv.width=cv.height=64;
   const info=el('div','texinfo');info.append(el('b',null,t.name),el('span','muted',t.width+'×'+t.height+' • '+t.format+' • '+(used?'ใช้อยู่':'ไม่มีชิ้นส่วนใช้')));
   const acts=el('div','texacts');
   acts.append(btn('⬇ ถอดรูป',async()=>{const im=await textureRgba(await project.baseBytes(key),t.name);if(!im)throw new Error('ถอดรูปแบบนี้ไม่ได้');const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.rgba),im.width,im.height),0,0);const blob=await new Promise(r=>c.toBlob(r,'image/png'));await saveFile(new Uint8Array(await blob.arrayBuffer()),t.name+'.png')}),
    btn('🖼 เปลี่ยนรูป',async()=>{const img=await pickImage();if(!img)return;const r=await replaceTexture(await project.baseBytes(key),t.name,img);await commit(key,r.bytes,'เปลี่ยนรูป '+t.name+' ('+r.width+'×'+r.height+')')}),
    btn('🎨 สีล้วน',async()=>{const c=await pickColor();if(!c)return;const r=await solidTexture(await project.baseBytes(key),t.name,c);await commit(key,r.bytes,t.name+' เป็นสีล้วน')}));
   card.append(cv,info,acts);body.append(card);
   thumbs.push([t.name,cv])}
  if(thumbs.length)(async()=>{const cvs=new Map(thumbs);await thumbnails(bytes,thumbs.map(x=>x[0]),64,(n,px)=>{if(S.run!==run)return false;const c=cvs.get(n);if(c)c.getContext('2d').putImageData(new ImageData(px,64,64),0,0)})})().catch(()=>{});
  if(project.edits.has(key)){const r=btn('↩ ยกเลิกการแก้พื้นผิวในไฟล์นี้',async()=>{project.dropEdit(key);toast('ยกเลิกแล้ว');await render()});body.prepend(r)}}
 function pickColor(){return new Promise(res=>{const i=document.createElement('input');i.type='color';i.value='#ffffff';i.onchange=()=>res(i.value);i.oncancel=()=>res(null);i.click()})}
 $('#texBtn').onclick=()=>guard('กำลังอ่านรายการพื้นผิว…',async()=>{if(!project.root)return toast('เปิด dlc.rpf ก่อน');await scan();sel.textContent='';for(const k of S.ytd){const o=el('option',null,k.split('>').pop()+'  ('+k+')');o.value=k;sel.append(o)}
  const named=S.ytd.find(k=>S.models.some(m=>m.split('>').pop().replace(/\.[a-z]+$/i,'')===k.split('>').pop().replace(/\.[a-z]+$/i,'')));S.key=named||S.ytd[0]||null;if(S.key)sel.value=S.key;dlg.hidden=false;await render()});
 sel.onchange=()=>guard('กำลังอ่าน…',async()=>{S.key=sel.value;await render()});$('#texX').onclick=()=>dlg.hidden=true}
