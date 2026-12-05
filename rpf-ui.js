import {openRpf,fromFile,readResource,ENC,sniff,shifted} from './rpf.js';
import {buildYft} from './yft-view.js';
let viewerHook=null;export const setViewerHook=f=>viewerHook=f;
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,'');
const KEY='gtav-aes-key';let archive=null,stack=[],keyBytes=null;
try{const k=localStorage.getItem(KEY);if(k)keyBytes=Uint8Array.from(k.match(/../g).map(h=>parseInt(h,16)))}catch{}
const say=(m,err)=>{const el=$('#rpfStatus');el.textContent=m;el.className=err?'notice-inline':'muted'};
const kb=n=>n>1048576?(n/1048576).toFixed(2)+' MB':(n/1024).toFixed(1)+' KB';
export function parseKey(buf){const t=new TextDecoder().decode(buf).replace(/\s|0x/gi,'');if(/^[0-9a-f]{64}$/i.test(t))return Uint8Array.from(t.match(/../g).map(h=>parseInt(h,16)));if(buf.length===32)return new Uint8Array(buf);throw new Error('AES key ต้องเป็นไฟล์ 32 ไบต์ หรือข้อความ hex 64 ตัวอักษร')}
$('#rpfKeyBtn').onclick=()=>$('#rpfKeyInput').click();
$('#rpfKeyInput').onchange=async e=>{try{keyBytes=parseKey(new Uint8Array(await e.target.files[0].arrayBuffer()));localStorage.setItem(KEY,[...keyBytes].map(b=>b.toString(16).padStart(2,'0')).join(''));say('บันทึก AES key ไว้ในเครื่องนี้แล้ว (ไม่ถูกอัปโหลด)')}catch(x){say(x.message,true)}e.target.value=''};
$('#rpfKeyClear').onclick=()=>{keyBytes=null;try{localStorage.removeItem(KEY)}catch{}say('ลบ AES key แล้ว')};
$('#rpfFilter').oninput=render;
function download(bytes,name){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function render(){const box=$('#rpfList'),q=$('#rpfFilter').value.toLowerCase();box.innerHTML='';if(!archive)return;
 const rows=archive.files.filter(e=>e.path.toLowerCase().includes(q)).slice(0,500);
 if(!rows.length){box.innerHTML='<div class="muted">ไม่พบไฟล์</div>';return}
 for(const e of rows){const ext=e.name.split('.').pop().toLowerCase();const row=document.createElement('div');row.className='rpf-row';
  row.innerHTML=`<div><b>${esc(e.name)}</b><small>${esc(e.path)} • ${e.kind==='res'?'resource':'ไบนารี'} • ${kb(e.size||e.usize)}</small></div>`;
  const act=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=async()=>{try{say('กำลังอ่าน '+e.name+' …');await f();}catch(x){console.error(x);say(e.name+': '+x.message,true)}};row.appendChild(b)};
  if(ext==='rpf')act('เปิด',async()=>{const n=await archive.openNested(e);stack.push(archive);archive=n;render();say('เปิด RPF ซ้อนใน: '+e.name)});
  act('บันทึก',async()=>{const d=await archive.extract(e);download(d,e.name);say('บันทึก '+e.name+' ('+kb(d.length)+')')});
  if(ext==='yft'&&viewerHook)act('ดู 3D',async()=>{const {root,stats}=await buildYft(await archive.extract(e),e.name);viewerHook(root,e.name,stats);say(`${e.name}: ${stats.parts} ชิ้น • ${stats.verts.toLocaleString()} จุดยอด • ${Math.round(stats.tris).toLocaleString()} สามเหลี่ยม (ยังไม่มีพื้นผิว)`)});
  if(e.kind==='res')act('ข้อมูล',async()=>{const r=await readResource(await archive.extract(e));say(`${e.name}: RSC7 v${r.version} • system ${kb(r.systemSize)} • graphics ${kb(r.graphicsSize)} • คลายแล้ว ${kb(r.data.length)} — ยังไม่แปลงเป็นโมเดล 3D`)});
  box.appendChild(row)}
 if(archive.files.length>rows.length&&!q)box.insertAdjacentHTML('beforeend',`<div class="muted">แสดง ${rows.length} จาก ${archive.files.length} — ใช้ช่องค้นหา</div>`)}
export async function openRpfFile(file){document.querySelector('.tab[data-panel="rpf"]').click();stack=[];const rd=fromFile(file);
 const ok=a=>{archive=a;const c={};a.files.forEach(e=>{const x=e.name.split('.').pop().toLowerCase();c[x]=(c[x]||0)+1});
  say(`${file.name}: ${a.files.length} ไฟล์ • ${Object.entries(c).sort((x,y)=>y[1]-x[1]).slice(0,8).map(([k,v])=>k+' '+v).join(', ')} • เข้ารหัส: ${a.encryption===ENC.AES?'AES':'ไม่เข้ารหัส'}`);render()};
 try{ok(await openRpf(rd,{key:keyBytes}))}
 catch(x){archive=null;render();let d='';
  try{const s=await sniff(rd);
   if(s.rpf7At>0&&!/AES|NG/.test(x.message)){try{ok(await openRpf(shifted(rd,s.rpf7At),{key:keyBytes}));say($('#rpfStatus').textContent+` (พบ RPF7 ซ่อนที่ offset ${s.rpf7At})`);return}catch(y){x=y}}
   d=`\nชนิดที่ตรวจพบ: ${s.kind}\nขนาด: ${s.size} ไบต์\nอักษรแรก: ${s.ascii}\n32 ไบต์แรก: ${s.hex}${s.rpf7At>0?'\nพบ RPF7 ที่ offset '+s.rpf7At:''}`}catch{}
  say(x.message+d,true);$('#rpfStatus').style.whiteSpace='pre-wrap';$('#rpfStatus').style.wordBreak='break-all'}}
$('#rpfUp').onclick=()=>{if(stack.length){archive=stack.pop();render();say('กลับไป RPF ชั้นนอก')}};
