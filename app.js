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
const project=new Project();let model=null,sel=null,tool='select',models=[],cur='',AESKEY=null,need=true;const inv=()=>need=true;
try{const k=localStorage.getItem('gtav-aes');if(k)AESKEY=Uint8Array.from(k.match(/../g).map(h=>parseInt(h,16)))}catch{}
// ---------- status / errors (errors stay visible; they are never silent) ----------
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),3500)};
const status=(m,err)=>{const t=$('#stTxt');t.textContent=m;t.classList.toggle('err',!!err)};
function fail(e,where=''){console.error(e);const m=(e&&e.message)||String(e);status('⚠ '+m,true);toast(m);
 $('#errlog').textContent=`ข้อผิดพลาดล่าสุด ${where}\n${m}\n${((e&&e.stack)||'').split('\n').slice(0,4).join('\n')}`;$('#startErr').textContent='⚠ '+m}
addEventListener('error',e=>fail(e.error||e.message,'(window)'));addEventListener('unhandledrejection',e=>fail(e.reason,'(promise)'));
const busy=(on,m)=>{$('#busy').hidden=!on;if(m)$('#busyTxt').textContent=m};const tick=()=>new Promise(r=>setTimeout(r,30));
async function guard(msg,fn){busy(true,msg);await tick();try{return await fn()}catch(e){fail(e,msg)}finally{busy(false)}}
function download(bytes,name){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
async function saveFile(bytes,name){const f=new File([bytes],name);try{if(navigator.canShare?.({files:[f]})){await navigator.share({files:[f]});return}}catch(e){if(e.name==='AbortError')return}download(bytes,name)}
// ---------- three.js: one canvas, four viewports ----------
const cv=$('#cv'),renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setScissorTest(true);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x161920);
scene.add(new THREE.HemisphereLight(0xffffff,0x303040,1.7));const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(3,5,4);scene.add(sun);const grid=new THREE.GridHelper(10,20,0x3a4050,0x232733);scene.add(grid);
const V={};
function mk(id,cam,ortho){const el=$(`.vp[data-v=${id}]`),o=new OrbitControls(cam,el);o.enableDamping=false;o.addEventListener('change',inv);
 if(ortho){o.enableRotate=false;o.touches={ONE:THREE.TOUCH.PAN,TWO:THREE.TOUCH.DOLLY_PAN};o.mouseButtons={LEFT:THREE.MOUSE.PAN,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN}}
 return V[id]={id,el,cam,o,ortho,half:2,ptrs:new Set()}}
const persp=new THREE.PerspectiveCamera(50,1,.01,500);persp.position.set(2.5,1.6,3);mk('persp',persp,false);
for(const [id,up] of [['top',[0,0,-1]],['front',[0,1,0]],['left',[0,1,0]]]){const c=new THREE.OrthographicCamera(-2,2,2,-2,.01,1000);c.up.set(...up);c.position.set(id==='top'?0:id==='left'?-5:0,id==='top'?5:2,id==='front'?-5:0);c.lookAt(0,0,0);mk(id,c,true)}
const tc=new TransformControls(persp,V.persp.el);tc.setSize(1.1);scene.add(tc.getHelper());tc.getHelper().visible=false;tc.enabled=false;
tc.addEventListener('change',inv);tc.addEventListener('dragging-changed',e=>V.persp.o.enabled=!e.value);tc.addEventListener('objectChange',syncXf);
let before=null;const undoS=[],redoS=[];const snap=o=>({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});const apply=s=>{s.o.position.copy(s.p);s.o.quaternion.copy(s.q);s.o.scale.copy(s.s);syncXf();inv()};
tc.addEventListener('mouseDown',()=>{if(tc.object)before=snap(tc.object)});tc.addEventListener('mouseUp',()=>{if(before){undoS.push(before);redoS.length=0;before=null}});
function resize(){const r=cv.getBoundingClientRect();renderer.setSize(r.width,r.height,false);inv()}new ResizeObserver(resize).observe($('#views'));
function render(){const cr=cv.getBoundingClientRect(),H=cr.height;renderer.setViewport(0,0,cr.width,H);renderer.setScissor(0,0,cr.width,H);renderer.setClearColor(0x0e1014);renderer.clear();
 for(const v of Object.values(V)){const r=v.el.getBoundingClientRect();if(r.width<2||r.height<2)continue;const x=r.left-cr.left,y=H-(r.bottom-cr.top),a=r.width/r.height;
  if(v.ortho){v.cam.left=-v.half*a;v.cam.right=v.half*a;v.cam.top=v.half;v.cam.bottom=-v.half}else v.cam.aspect=a;v.cam.updateProjectionMatrix();
  renderer.setViewport(x,y,r.width,r.height);renderer.setScissor(x,y,r.width,r.height);renderer.render(scene,v.cam)}}
renderer.setAnimationLoop(()=>{if(need){need=false;render()}});
function frameAll(){if(!model)return;const b=new THREE.Box3().setFromObject(model),c=b.getCenter(new THREE.Vector3()),r=Math.max(b.getSize(new THREE.Vector3()).length()*.5,.3),d=r*3;
 persp.position.copy(c).addScaledVector(new THREE.Vector3(.9,.55,1.1).normalize(),r*2.4);persp.near=r/100;persp.far=r*60;V.persp.o.target.copy(c);V.persp.o.update();
 for(const [id,dir] of [['top',[0,1,0]],['front',[0,0,-1]],['left',[-1,0,0]]]){const v=V[id];v.cam.position.copy(c).addScaledVector(new THREE.Vector3(...dir),d);v.o.target.copy(c);v.cam.zoom=1;v.half=r*1.15;v.cam.far=d*4;v.cam.lookAt(c);v.cam.updateProjectionMatrix();v.o.update()}inv()}
// ---------- viewport interaction: tap = select, 1 finger in Top/Front/Left = move selected part ----------
const ray=new THREE.Raycaster(),pt=new THREE.Vector2();const parts=()=>{const a=[];model?.traverse(o=>{if(o.isMesh)a.push(o)});return a};
const ndc=(v,e)=>{const r=v.el.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,v.cam)};
let drag=null,tap=null;
function setAct(id){$$('.vp').forEach(e=>e.classList.toggle('act',e.dataset.v===id))}
for(const v of Object.values(V)){
 v.el.addEventListener('pointerdown',e=>{v.ptrs.add(e.pointerId);setAct(v.id);if(v.ptrs.size>1){tap=null;if(drag){drag=null;v.o.enabled=true}return}tap={x:e.clientX,y:e.clientY,t:Date.now()};
  if(v.ortho&&sel&&tool==='translate'&&model){ndc(v,e);if(ray.intersectObject(sel,false).length){drag={v,id:e.pointerId,x:e.clientX,y:e.clientY,b:snap(sel)};v.o.enabled=false;e.stopImmediatePropagation()}}},true);
 v.el.addEventListener('pointermove',e=>{if(!drag||drag.v!==v||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  const r=v.el.getBoundingClientRect(),u=2*v.half/v.cam.zoom/r.height,R=new THREE.Vector3().setFromMatrixColumn(v.cam.matrixWorld,0),U=new THREE.Vector3().setFromMatrixColumn(v.cam.matrixWorld,1);
  const w=sel.getWorldPosition(new THREE.Vector3()).addScaledVector(R,dx*u).addScaledVector(U,-dy*u);sel.position.copy(sel.parent.worldToLocal(w));syncXf();inv();tap=null});
 const up=e=>{v.ptrs.delete(e.pointerId);if(drag&&drag.v===v&&e.pointerId===drag.id){undoS.push(drag.b);redoS.length=0;drag=null;v.o.enabled=true;return}
  if(!tap||!model||e.type==='pointercancel')return;const m=Math.hypot(e.clientX-tap.x,e.clientY-tap.y),dt=Date.now()-tap.t;tap=null;if(m>8||dt>400||tc.dragging)return;
  ndc(v,e);const hit=ray.intersectObjects(parts().filter(p=>p.visible),false)[0];select(hit?hit.object:null);if(hit)status('เลือก '+hit.object.name)};
 v.el.addEventListener('pointerup',up);v.el.addEventListener('pointercancel',up)}
// ---------- tools ----------
function setTool(t){tool=t;$$('#tools [data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===t));const h=tc.getHelper();
 if(t==='select'||!sel){tc.detach();h.visible=false;tc.enabled=false}else{tc.setMode(t==='translate'?'translate':t);tc.attach(sel);h.visible=true;tc.enabled=true}
 $('#hint').textContent={select:'แตะชิ้นส่วนเพื่อเลือก • 1 นิ้ว: หมุน • 2 นิ้ว: เลื่อน/ซูม',translate:'ลากลูกศรใน Perspective หรือลากชิ้นใน Top/Front/Left • 2 นิ้ว: เลื่อน/ซูม',rotate:'ลากวงแหวนใน Perspective',scale:'ลากกล่องใน Perspective'}[t];inv()}
$$('#tools [data-m]').forEach(b=>b.onclick=()=>{if(!sel&&b.dataset.m!=='select')toast('แตะเลือกชิ้นส่วนก่อน');setTool(b.dataset.m)});
function select(o){if(sel?.material?.emissive)sel.material.emissive.setHex(0);sel=o;if(o){o.material.emissive?.setHex(0x40240f);status('เลือก: '+o.name)}
 setTool(tool);$('#selName').textContent=$('#selName2').textContent=o?'ชิ้นส่วน: '+o.name:'ยังไม่ได้เลือกชิ้นส่วน';
 if(o?.material){$('#color').value='#'+o.material.color.getHexString();$('#rough').value=o.material.roughness??.5;$('#metal').value=o.material.metalness??0}syncXf();renderParts();inv()}
const D=Math.PI/180;const xfIn=[];
(function(){const g=$('#xfGrid');for(const [lab,k] of [['ตำแหน่ง','p'],['หมุน°','r'],['ขนาด','s']]){g.insertAdjacentHTML('beforeend',`<span class="muted">${lab}</span>`);
 for(let i=0;i<3;i++){const inp=document.createElement('input');inp.type='number';inp.step=k==='r'?'1':'0.01';inp.inputMode='decimal';inp.dataset.k=k;inp.dataset.i=i;xfIn.push(inp);g.appendChild(inp);
  inp.onchange=()=>{if(!sel)return;undoS.push(snap(sel));redoS.length=0;const f=k=>xfIn.filter(x=>x.dataset.k===k).map(x=>parseFloat(x.value)||0);
   if(k==='p')sel.position.set(...f('p'));if(k==='r'){const r=f('r');sel.rotation.set(r[0]*D,r[1]*D,r[2]*D)}if(k==='s')sel.scale.set(...f('s').map(v=>v||1));syncXf();inv()}}}})();
function syncXf(){xfIn.forEach(x=>{if(!sel){x.value='';return}const i=+x.dataset.i,v=x.dataset.k==='p'?sel.position.getComponent(i):x.dataset.k==='s'?sel.scale.getComponent(i):[sel.rotation.x,sel.rotation.y,sel.rotation.z][i]/D;x.value=(+v.toFixed(3)).toString()})}
$('#reset').onclick=()=>{if(!sel)return;undoS.push(snap(sel));sel.position.set(0,0,0);sel.quaternion.identity();sel.scale.set(1,1,1);syncXf();inv()};
$('#undo').onclick=()=>{const s=undoS.pop();if(!s)return toast('ไม่มีให้ย้อนกลับ');redoS.push(snap(s.o));apply(s)};$('#redo').onclick=()=>{const s=redoS.pop();if(!s)return toast('ไม่มีให้ทำซ้ำ');undoS.push(snap(s.o));apply(s)};
const hideSel=()=>{if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');sel.visible=false;select(null)};$('#hideSel').onclick=$('#delBtn').onclick=hideSel;$('#matBtn').onclick=()=>ptab('mat');
$('#color').oninput=e=>{sel?.material.color.set(e.target.value);inv()};$('#rough').oninput=e=>{if(sel){sel.material.roughness=+e.target.value;inv()}};$('#metal').oninput=e=>{if(sel){sel.material.metalness=+e.target.value;inv()}};
$$('.chips .soon').forEach(b=>b.onclick=()=>toast(b.textContent+' ยังไม่รองรับ (กำลังพัฒนา)'));
$('#layoutBtn').onclick=()=>{const s=$('#views');s.classList.toggle('single');inv()};$$('.exp').forEach(b=>b.onclick=e=>{e.stopPropagation();const vp=b.closest('.vp');setAct(vp.dataset.v);$('#views').classList.toggle('single');inv()});
// ---------- model ----------
function setModel(obj,name){if(model){tc.detach();scene.remove(model);model.traverse(o=>o.geometry?.dispose())}model=obj;sel=null;undoS.length=redoS.length=0;scene.add(obj);
 $('#start').hidden=true;$('#title').textContent=name;grid.position.y=new THREE.Box3().setFromObject(obj).min.y;setTool('select');frameAll();renderParts();syncXf();ptab('scene')}
async function showYft(key){await guard('กำลังแปลงโมเดล…',async()=>{status('กำลังอ่าน '+key.split('>').pop()+' …');const bytes=await project.extract(key);const {root,stats}=await buildYft(bytes,key.split('>').pop());setModel(root,key.split('>').pop());
 $('#sub').textContent=`${stats.parts} ชิ้น • ${stats.verts.toLocaleString()} จุดยอด • ยังไม่มีพื้นผิว`;status(`โหลดแล้ว: ${stats.parts} ชิ้น ${Math.round(stats.tris).toLocaleString()} สามเหลี่ยม`)})}
async function openAny(file){const x=file.name.split('.').pop().toLowerCase();
 if(x==='rpf'){await guard('กำลังเปิด RPF…',async()=>{await project.open(file,AESKEY);$('#title').textContent=file.name;busy(true,'กำลังหารถใน RPF…');await tick();
  models=await project.scanModels('',project.root,[],k=>$('#busyTxt').textContent='ตรวจ '+k);cur='';renderFiles();$('#sub').textContent=`${project.root.files.length} ไฟล์ • พบ ${models.length} โมเดล YFT`;status($('#sub').textContent);
  if(models.length){busy(false);await showYft(models[0].key)}else{ptab('files');toast('ไม่พบไฟล์ .yft ใน RPF นี้')}});return}
 await guard('กำลังเปิดไฟล์…',async()=>{const buf=await file.arrayBuffer();
  if(x==='yft'){const {root,stats}=await buildYft(new Uint8Array(buf),file.name);setModel(root,file.name);$('#sub').textContent=`${stats.parts} ชิ้น • ${stats.verts.toLocaleString()} จุดยอด`}
  else{let o;if(x==='glb'||x==='gltf')o=(await new GLTFLoader().parseAsync(buf,'')).scene;else if(x==='obj')o=new OBJLoader().parse(new TextDecoder().decode(buf));
   else if(x==='stl')o=new THREE.Mesh(new STLLoader().parse(buf),new THREE.MeshStandardMaterial({color:0xb7bfd2}));else throw new Error('ไม่รองรับไฟล์ .'+x);const g=new THREE.Group();g.add(o);setModel(g,file.name)}})}
// ---------- panels ----------
function ptab(t){$$('#ptabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));$$('.pane').forEach(p=>p.hidden=p.id!=='p-'+t);if(t==='out')renderOut()}$$('#ptabs button').forEach(b=>b.onclick=()=>ptab(b.dataset.t));$('#expBtn').onclick=()=>ptab('out');
function renderParts(){const q=($('#pq').value||'').toLowerCase(),box=$('#parts');if(!model){box.innerHTML='<p class="muted">ยังไม่มีโมเดล</p>';return}box.innerHTML='';
 parts().filter(p=>p.name.toLowerCase().includes(q)).forEach(p=>{const d=document.createElement('div');d.className='item'+(p===sel?' sel':'');d.innerHTML=`<div><b>${esc(p.name)}</b><small>${p.geometry.index?p.geometry.index.count/3|0:0} สามเหลี่ยม</small></div>`;d.onclick=()=>select(p);
  const e=document.createElement('button');e.textContent=p.visible?'👁':'🚫';e.onclick=ev=>{ev.stopPropagation();p.visible=!p.visible;if(!p.visible&&p===sel)select(null);else{renderParts();inv()}};d.appendChild(e);box.appendChild(d)})}
$('#pq').oninput=renderParts;$('#showAll').onclick=()=>{parts().forEach(p=>p.visible=true);renderParts();inv()};$('#hideAll').onclick=()=>{select(null);parts().forEach(p=>p.visible=false);renderParts();inv()};
let renderTok=0;function renderFiles(){const my=++renderTok,mbox=$('#models');mbox.innerHTML='';
 if(models.length){mbox.insertAdjacentHTML('beforeend','<h3>รถ / โมเดลที่พบ</h3>');models.forEach(m=>{const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(m.name)}${m.hi?'<span class="tag">hi</span>':''}</b><small>${esc(m.where)} • ${kb(m.size)}</small></div>`;
  const b=document.createElement('button');b.textContent='เปิด';b.onclick=()=>showYft(m.key);d.appendChild(b);mbox.appendChild(d)})}
 const list=$('#list');list.innerHTML='';if(!project.root)return;
 (async()=>{const arc=await project.archiveOf(cur?cur.slice(0,-1):'');if(my!==renderTok)return;const q=$('#q').value.toLowerCase(),crumb=$('#crumb');crumb.innerHTML=`<h3>ไฟล์ทั้งหมด${cur?' › '+esc(cur.slice(0,-1).replace(/>/g,' › ')):''}</h3>`;
  if(cur){const up=document.createElement('button');up.textContent='↰ ชั้นนอก';up.onclick=()=>{const i=cur.slice(0,-1).lastIndexOf('>');cur=i<0?'':cur.slice(0,i+1);renderFiles()};crumb.appendChild(up)}
  arc.files.filter(f=>f.path.toLowerCase().includes(q)).slice(0,300).forEach(f=>{const key=cur+f.path,x=f.name.split('.').pop().toLowerCase(),edited=project.edits.has(key),d=document.createElement('div');d.className='item';
   d.innerHTML=`<div><b>${esc(f.name)}${edited?'<span class="tag">แก้แล้ว</span>':''}</b><small>${esc(f.path)} • ${kb(f.size||f.usize)}</small></div>`;const add=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;d.appendChild(b)};
   if(x==='rpf')add('เปิด',()=>{cur=key+'>';renderFiles()});if(x==='yft')add('ดู',()=>showYft(key));add('บันทึก',()=>guard('กำลังแตกไฟล์…',async()=>saveFile(await project.extract(key),f.name)));add('แทนที่',()=>{replKey=key;$('#replIn').click()});list.appendChild(d)})})().catch(e=>fail(e,'ไฟล์'))}
$('#q').oninput=renderFiles;let replKey=null;$('#replIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!replKey)return;project.replace(replKey,new Uint8Array(await f.arrayBuffer()));toast('แทนที่ '+replKey.split('>').pop()+' ด้วย '+f.name);renderFiles()};
function renderOut(){const n=project.edits.size;$('#editInfo').innerHTML=project.root?(n?`ไฟล์ที่แทนที่แล้ว ${n} ไฟล์:<br>`+[...project.edits.keys()].map(k=>'• '+esc(k.replace(/>/g,' › '))).join('<br>'):'ยังไม่มีไฟล์ที่แทนที่ — จะบันทึกเหมือนไฟล์เดิม'):'เปิดไฟล์ .rpf ก่อนจึงจะบันทึกเป็น dlc.rpf ได้'}
$('#saveRpf').onclick=()=>{if(!project.root)return toast('ยังไม่ได้เปิด RPF');guard('กำลังสร้าง dlc.rpf…',async()=>{const b=await project.exportBytes();await saveFile(b,'dlc.rpf');status(`สร้าง dlc.rpf แล้ว (${kb(b.length)})`)})};
$('#saveGlb').onclick=()=>{if(!model)return toast('ยังไม่มีโมเดล');guard('กำลังส่งออก GLB…',async()=>{const buf=await new Promise((ok,no)=>new GLTFExporter().parse(model,ok,no,{binary:true}));await saveFile(new Uint8Array(buf),'model.glb')})};
const pick=()=>$('#fileIn').click();$('#openBtn').onclick=pick;$('#startBtn').onclick=pick;$('#fileIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openAny(f)};
$('#keyBtn').onclick=()=>$('#keyIn').click();$('#keyIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const buf=new Uint8Array(await f.arrayBuffer()),t=new TextDecoder().decode(buf).replace(/\s|0x/gi,'');
 AESKEY=/^[0-9a-f]{64}$/i.test(t)?Uint8Array.from(t.match(/../g).map(h=>parseInt(h,16))):buf.length===32?buf:null;if(!AESKEY)throw new Error('AES key ต้องเป็นไฟล์ 32 ไบต์ หรือข้อความ hex 64 ตัว');
 localStorage.setItem('gtav-aes',[...AESKEY].map(b=>b.toString(16).padStart(2,'0')).join(''));toast('บันทึก AES key ในเครื่องนี้แล้ว — เปิด RPF ใหม่อีกครั้ง')}catch(x){fail(x,'AES key')}};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});setTool('select');resize();
