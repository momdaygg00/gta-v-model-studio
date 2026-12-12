/* Momday — texture manager dialog: take a texture out as a picture, put a new picture in, make it a plain colour, or add a texture a part asks for but the pack does not have */
import {listTextures,textureRgba,replaceTexture,solidTexture,addTexture,yftTextureNames} from './texman.js';
export function initTexUI({project,$,toast,guard,saveFile,pickImage}){
 const dlg=$('#texDlg'),body=$('#texBody'),sel=$('#texYtd'),S={ytd:[],models:[],asked:new Set(),have:new Set(),key:null};
 const low=s=>String(s).toLowerCase(),tick=()=>new Promise(r=>setTimeout(r));
 async function walk(arc,prefix,out){for(const e of arc.files){const k=prefix+e.path,n=e.name.toLowerCase();if(/\.ytd$/.test(n))out.ytd.push(k);else if(/\.(yft|ydr|ydd)$/.test(n))out.models.push(k);else if(/\.rpf$/.test(n)&&(e.usize||e.size)>4096){try{await walk(await project.archiveOf(k),k+'>',out)}catch{}}}}
 async function scan(){const out={ytd:[],models:[]};await walk(project.root,'',out);for(const [k,v] of project.edits)if(v&&/\.ytd$/i.test(k)&&!out.ytd.includes(k))out.ytd.push(k);S.ytd=out.ytd;S.models=out.models;
  S.asked=new Set();for(const k of S.models.slice(0,16)){try{for(const n of await yftTextureNames(await project.baseBytes(k)))S.asked.add(n)}catch{}}
  S.have=new Set();for(const k of S.ytd){try{for(const t of await listTextures(await project.baseBytes(k)))S.have.add(low(t.name))}catch{}}}
 const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
 const btn=(txt,fn)=>{const b=el('button','pill2',txt);b.onclick=()=>guard('กำลังทำงาน…',fn);return b};
 async function commit(key,bytes,msg){project.replace(key,bytes);S.have=new Set(S.have);toast(msg+' — กด 💾 บันทึกเพื่อเขียนลง dlc.rpf');await render()}
 async function render(){body.textContent='';const key=S.key;if(!key){body.append(el('div','muted','ไม่พบไฟล์ .ytd ใน RPF นี้'));return}
  const bytes=await project.baseBytes(key),list=await listTextures(bytes),mine=new Set(list.map(t=>low(t.name)));
  const all=[...S.asked].filter(n=>!S.have.has(n)),generic=all.filter(n=>/^vehicle_generic|^vehshare|^std_/.test(n)),missing=all.filter(n=>!generic.includes(n));
  if(missing.length){const box=el('div','texmiss');box.append(el('b',null,'ชิ้นส่วนต้องการแต่ยังไม่มีรูป ('+missing.length+')'));for(const n of missing){const row=el('div','texrow'),nm=el('span','texname',n);row.append(nm,btn('➕ ใส่รูป',async()=>{const img=await pickImage();if(!img)return;const r=await addTexture(await project.baseBytes(key),n,img,S.asked);S.have.add(n);await commit(key,r.bytes,'เพิ่มพื้นผิว '+n)}));box.append(row)}body.append(box)}
  if(generic.length)body.append(el('div','muted','พื้นผิวกลางของเกม (มีอยู่แล้ว ไม่ต้องเพิ่ม): '+generic.length+' รายการ'));
  const keep=list.slice().sort((a,b)=>(S.asked.has(low(b.name))-S.asked.has(low(a.name)))||b.capacity-a.capacity);
  for(const t of keep){const used=S.asked.has(low(t.name)),card=el('div','texcard'),cv=el('canvas','texthumb');cv.width=cv.height=64;
   const info=el('div','texinfo');info.append(el('b',null,t.name),el('span','muted',t.width+'×'+t.height+' • '+t.format+' • '+(used?'ใช้อยู่':'ไม่มีชิ้นส่วนใช้')));
   const acts=el('div','texacts');
   acts.append(btn('⬇ ถอดรูป',async()=>{const im=await textureRgba(await project.baseBytes(key),t.name);if(!im)throw new Error('ถอดรูปแบบนี้ไม่ได้');const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.rgba),im.width,im.height),0,0);const blob=await new Promise(r=>c.toBlob(r,'image/png'));await saveFile(new Uint8Array(await blob.arrayBuffer()),t.name+'.png')}),
    btn('🖼 เปลี่ยนรูป',async()=>{const img=await pickImage();if(!img)return;const r=await replaceTexture(await project.baseBytes(key),t.name,img);await commit(key,r.bytes,'เปลี่ยนรูป '+t.name+' ('+r.width+'×'+r.height+')')}),
    btn('🎨 สีล้วน',async()=>{const c=await pickColor();if(!c)return;const r=await solidTexture(await project.baseBytes(key),t.name,c);await commit(key,r.bytes,t.name+' เป็นสีล้วน')}));
   card.append(cv,info,acts);body.append(card);
   textureRgba(bytes,t.name).then(im=>{if(!im)return;const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(im.rgba),im.width,im.height),0,0);const x=cv.getContext('2d');x.drawImage(c,0,0,64,64)}).catch(()=>{})}
  if(project.edits.has(key)){const r=btn('↩ ยกเลิกการแก้พื้นผิวในไฟล์นี้',async()=>{project.dropEdit(key);toast('ยกเลิกแล้ว');await render()});body.prepend(r)}}
 function pickColor(){return new Promise(res=>{const i=document.createElement('input');i.type='color';i.value='#ffffff';i.onchange=()=>res(i.value);i.oncancel=()=>res(null);i.click()})}
 $('#texBtn').onclick=()=>guard('กำลังอ่านรายการพื้นผิว…',async()=>{if(!project.root)return toast('เปิด dlc.rpf ก่อน');await scan();sel.textContent='';for(const k of S.ytd){const o=el('option',null,k.split('>').pop()+'  ('+k+')');o.value=k;sel.append(o)}
  const named=S.ytd.find(k=>S.models.some(m=>m.split('>').pop().replace(/\.[a-z]+$/i,'')===k.split('>').pop().replace(/\.[a-z]+$/i,'')));S.key=named||S.ytd[0]||null;if(S.key)sel.value=S.key;dlg.hidden=false;await render()});
 sel.onchange=()=>guard('กำลังอ่าน…',async()=>{S.key=sel.value;await render()});$('#texX').onclick=()=>dlg.hidden=true}
