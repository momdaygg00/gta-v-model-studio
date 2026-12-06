import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {Project} from './project.js';
import {buildYft} from './yft-view.js';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const kb=n=>n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
const project=new Project();let model=null,sel=null,models=[],cur='',AESKEY=null;
try{const k=localStorage.getItem('gtav-aes');if(k)AESKEY=Uint8Array.from(k.match(/../g).map(h=>parseInt(h,16)))}catch{}
// ---------- UI helpers ----------
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),3500)};
const busy=(on,m)=>{$('#busy').hidden=!on;if(m)$('#busyTxt').textContent=m};
const tick=()=>new Promise(r=>setTimeout(r,30));
async function guard(msg,fn){busy(true,msg);await tick();try{return await fn()}catch(e){console.error(e);toast(e.message||String(e))}finally{busy(false)}}
function download(bytes,name){const blob=new Blob([bytes]);const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
async function saveFile(bytes,name){const f=new File([bytes],name);try{if(navigator.canShare?.({files:[f]})){await navigator.share({files:[f]});return}}catch(e){if(e.name==='AbortError')return}download(bytes,name)}
// ---------- three.js ----------
const cv=$('#cv'),renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0f1115);
const camera=new THREE.PerspectiveCamera(50,1,.01,500);camera.position.set(2.5,1.6,3);
scene.add(new THREE.HemisphereLight(0xffffff,0x303040,1.6));const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(3,5,4);scene.add(sun);
const grid=new THREE.GridHelper(10,20,0x3a4050,0x232733);scene.add(grid);
const orbit=new OrbitControls(camera,cv);orbit.enableDamping=true;orbit.dampingFactor=.12;
const tc=new TransformControls(camera,cv);tc.setSize(1.1);scene.add(tc.getHelper());
tc.addEventListener('dragging-changed',e=>orbit.enabled=!e.value);
let before=null;const undoS=[],redoS=[];const snap=o=>({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});
const apply=s=>{s.o.position.copy(s.p);s.o.quaternion.copy(s.q);s.o.scale.copy(s.s)};
tc.addEventListener('mouseDown',()=>{if(tc.object)before=snap(tc.object)});tc.addEventListener('mouseUp',()=>{if(before){undoS.push(before);redoS.length=0;before=null}});
function resize(){const r=$('#stage').getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(r.height,1);camera.updateProjectionMatrix()}
new ResizeObserver(resize).observe($('#stage'));resize();
renderer.setAnimationLoop(()=>{orbit.update();renderer.render(scene,camera)});
function frame(v='persp'){if(!model)return;const b=new THREE.Box3().setFromObject(model),c=b.getCenter(new THREE.Vector3()),r=Math.max(b.getSize(new THREE.Vector3()).length()*.6,.5),d=r*2.2;
 const dir={persp:[.8,.5,1],top:[0,1,.001],front:[0,.1,1],side:[1,.1,0]}[v];camera.position.copy(c).addScaledVector(new THREE.Vector3(...dir).normalize(),d);orbit.target.copy(c);camera.near=r/100;camera.far=r*50;camera.updateProjectionMatrix();orbit.update()}
$$('#viewBtns [data-v]').forEach(b=>b.onclick=()=>frame(b.dataset.v));$('#frameBtn').onclick=()=>frame('persp');
// ---------- selection ----------
const ray=new THREE.Raycaster(),pt=new THREE.Vector2();let down=null;
cv.addEventListener('pointerdown',e=>down={x:e.clientX,y:e.clientY,t:Date.now()});
cv.addEventListener('pointerup',e=>{if(!down||!model)return;const m=Math.hypot(e.clientX-down.x,e.clientY-down.y),dt=Date.now()-down.t;down=null;if(m>8||dt>400||tc.dragging)return;
 const r=cv.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,camera);
 const hit=ray.intersectObjects(parts().filter(p=>p.visible),false)[0];select(hit?hit.object:null);if(hit)tab('edit')});
const parts=()=>{const a=[];model?.traverse(o=>{if(o.isMesh)a.push(o)});return a};
function select(o){if(sel?.material?.emissive)sel.material.emissive.setHex(0);sel=o;if(o){o.material.emissive?.setHex(0x1b2a66);tc.attach(o);$('#selName').textContent='เลือก: '+o.name;$('#color').value='#'+o.material.color.getHexString();$('#rough').value=o.material.roughness;$('#metal').value=o.material.metalness}else{tc.detach();$('#selName').textContent='แตะชิ้นส่วนในภาพเพื่อเลือก'}renderParts()}
// ---------- model ----------
function setModel(obj,name){if(model){tc.detach();scene.remove(model);model.traverse(o=>{o.geometry?.dispose()})}model=obj;sel=null;undoS.length=redoS.length=0;scene.add(obj);
 $('#start').hidden=true;$('#title').textContent=name;grid.position.y=new THREE.Box3().setFromObject(obj).min.y;frame('persp');renderParts()}
async function showYft(key){await guard('กำลังแปลงโมเดล…',async()=>{const bytes=await project.extract(key);const {root,stats}=await buildYft(bytes,key.split('>').pop());setModel(root,key.split('>').pop());
 $('#sub').textContent=`${stats.parts} ชิ้น • ${stats.verts.toLocaleString()} จุดยอด • ยังไม่มีพื้นผิว`;tab('parts')})}
async function openAny(file){const x=file.name.split('.').pop().toLowerCase();
 if(x==='rpf'){await guard('กำลังเปิด RPF…',async()=>{await project.open(file,AESKEY);$('#title').textContent=file.name;
  busy(true,'กำลังหารถใน RPF…');await tick();models=await project.scanModels('',project.root,[],k=>$('#busyTxt').textContent='ตรวจ '+k);cur='';renderFiles();
  $('#sub').textContent=`${project.root.files.length} ไฟล์ • พบ ${models.length} โมเดล YFT`;
  if(models.length){busy(false);await showYft(models[0].key)}else{$('#start').hidden=true;tab('files');toast('ไม่พบไฟล์ .yft ใน RPF นี้')}})
  .then(()=>{});return}
 await guard('กำลังเปิดไฟล์…',async()=>{const buf=await file.arrayBuffer();
  if(x==='yft'){const {root,stats}=await buildYft(new Uint8Array(buf),file.name);setModel(root,file.name);$('#sub').textContent=`${stats.parts} ชิ้น • ${stats.verts.toLocaleString()} จุดยอด`;tab('parts')}
  else{let o;if(x==='glb'||x==='gltf')o=(await new GLTFLoader().parseAsync(buf,'')).scene;else if(x==='obj')o=new OBJLoader().parse(new TextDecoder().decode(buf));
   else if(x==='stl')o=new THREE.Mesh(new STLLoader().parse(buf),new THREE.MeshStandardMaterial({color:0xb7bfd2}));else throw new Error('ไม่รองรับไฟล์ .'+x);
   const g=new THREE.Group();g.add(o);setModel(g,file.name);tab('parts')}})}
// ---------- panels ----------
function tab(t){$$('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));$$('.pane').forEach(p=>p.hidden=p.id!=='p-'+t);if(t==='out')renderOut()}
$$('#tabs button').forEach(b=>b.onclick=()=>tab(b.dataset.t));$('#grab').onclick=()=>$('#sheet').classList.toggle('tall');
function renderParts(){const q=($('#pq').value||'').toLowerCase(),box=$('#parts');if(!model){box.innerHTML='<p class="muted">ยังไม่มีโมเดล</p>';return}
 box.innerHTML='';parts().filter(p=>p.name.toLowerCase().includes(q)).forEach(p=>{const d=document.createElement('div');d.className='item'+(p===sel?' sel':'');
  d.innerHTML=`<div><b>${esc(p.name)}</b><small>${p.geometry.index?p.geometry.index.count/3|0:0} สามเหลี่ยม</small></div>`;d.onclick=()=>select(p);
  const e=document.createElement('button');e.textContent=p.visible?'👁':'🚫';e.onclick=ev=>{ev.stopPropagation();p.visible=!p.visible;if(!p.visible&&p===sel)select(null);else renderParts()};d.appendChild(e);box.appendChild(d)})}
$('#pq').oninput=renderParts;$('#showAll').onclick=()=>{parts().forEach(p=>p.visible=true);renderParts()};$('#hideAll').onclick=()=>{select(null);parts().forEach(p=>p.visible=false);renderParts()};
let renderTok=0;function renderFiles(){const my=++renderTok;const mbox=$('#models');mbox.innerHTML='';
 if(models.length){mbox.insertAdjacentHTML('beforeend','<h3>รถ / โมเดลที่พบ</h3>');models.forEach(m=>{const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(m.name)}${m.hi?'<span class="tag">hi</span>':''}</b><small>${esc(m.where)} • ${kb(m.size)}</small></div>`;
  const b=document.createElement('button');b.textContent='เปิด';b.onclick=()=>showYft(m.key);d.appendChild(b);mbox.appendChild(d)})}
 const list=$('#list');list.innerHTML='';if(!project.root){return}
 guard2(async()=>{const arc=await project.archiveOf(cur?cur.slice(0,-1):'');if(my!==renderTok)return;const q=$('#q').value.toLowerCase();
  const crumb=$('#crumb');crumb.innerHTML=`<h3>ไฟล์ทั้งหมด${cur?' › '+esc(cur.slice(0,-1).replace(/>/g,' › ')):''}</h3>`;
  if(cur){const up=document.createElement('button');up.textContent='↰ ขึ้นไปชั้นนอก';up.onclick=()=>{const i=cur.slice(0,-1).lastIndexOf('>');cur=i<0?'':cur.slice(0,i+1);renderFiles()};crumb.appendChild(up)}
  arc.files.filter(f=>f.path.toLowerCase().includes(q)).slice(0,300).forEach(f=>{const key=cur+f.path,x=f.name.split('.').pop().toLowerCase(),edited=project.edits.has(key);
   const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(f.name)}${edited?'<span class="tag">แก้แล้ว</span>':''}</b><small>${esc(f.path)} • ${kb(f.size||f.usize)}</small></div>`;
   const add=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;d.appendChild(b)};
   if(x==='rpf')add('เปิด',()=>{cur=key+'>';renderFiles()});if(x==='yft')add('ดู',()=>showYft(key));
   add('บันทึก',()=>guard('กำลังแตกไฟล์…',async()=>saveFile(await project.extract(key),f.name)));
   add('แทนที่',()=>{replKey=key;$('#replIn').click()});list.appendChild(d)})})}
const guard2=fn=>fn().catch(e=>toast(e.message));$('#q').oninput=renderFiles;
let replKey=null;$('#replIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!replKey)return;project.replace(replKey,new Uint8Array(await f.arrayBuffer()));toast('แทนที่ '+replKey.split('>').pop()+' ด้วย '+f.name);renderFiles()};
// edit
$$('#modes button').forEach(b=>b.onclick=()=>{$$('#modes button').forEach(x=>x.classList.toggle('on',x===b));tc.setMode(b.dataset.m)});
$('#undo').onclick=()=>{const s=undoS.pop();if(!s)return;redoS.push(snap(s.o));apply(s)};$('#redo').onclick=()=>{const s=redoS.pop();if(!s)return;undoS.push(snap(s.o));apply(s)};
$('#reset').onclick=()=>{if(!sel)return;undoS.push(snap(sel));sel.position.set(0,0,0);sel.quaternion.identity();sel.scale.set(1,1,1)};
$('#color').oninput=e=>sel?.material.color.set(e.target.value);$('#rough').oninput=e=>{if(sel)sel.material.roughness=+e.target.value};$('#metal').oninput=e=>{if(sel)sel.material.metalness=+e.target.value};
// export
function renderOut(){const n=project.edits.size;$('#editInfo').innerHTML=project.root?(n?`ไฟล์ที่แทนที่แล้ว ${n} ไฟล์:<br>`+[...project.edits.keys()].map(k=>'• '+esc(k.replace(/>/g,' › '))).join('<br>'):'ยังไม่มีไฟล์ที่แทนที่ — จะบันทึกเหมือนไฟล์เดิม'):'เปิดไฟล์ .rpf ก่อนจึงจะบันทึกเป็น dlc.rpf ได้'}
$('#saveRpf').onclick=()=>{if(!project.root)return toast('ยังไม่ได้เปิด RPF');guard('กำลังสร้าง dlc.rpf…',async()=>{const b=await project.exportBytes();await saveFile(b,'dlc.rpf');toast(`สร้าง dlc.rpf แล้ว (${kb(b.length)})`)})};
$('#saveGlb').onclick=()=>{if(!model)return toast('ยังไม่มีโมเดล');guard('กำลังส่งออก GLB…',async()=>{const buf=await new Promise((ok,no)=>new GLTFExporter().parse(model,ok,no,{binary:true}));await saveFile(new Uint8Array(buf),'model.glb')})};
// open
const pick=()=>$('#fileIn').click();$('#openBtn').onclick=pick;$('#startBtn').onclick=pick;$('#fileIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openAny(f)};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

$('#keyBtn').onclick=()=>$('#keyIn').click();
$('#keyIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const buf=new Uint8Array(await f.arrayBuffer());const t=new TextDecoder().decode(buf).replace(/\s|0x/gi,'');
 AESKEY=/^[0-9a-f]{64}$/i.test(t)?Uint8Array.from(t.match(/../g).map(h=>parseInt(h,16))):buf.length===32?buf:null;if(!AESKEY)throw new Error('AES key ต้องเป็นไฟล์ 32 ไบต์ หรือข้อความ hex 64 ตัว');
 localStorage.setItem('gtav-aes',[...AESKEY].map(b=>b.toString(16).padStart(2,'0')).join(''));toast('บันทึก AES key ในเครื่องนี้แล้ว (ไม่ถูกอัปโหลด) — เปิด RPF ใหม่อีกครั้ง')}catch(x){toast(x.message)}};
