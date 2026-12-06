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
const project=new Project();let sel=null,tool='select',models=[],cur='',AESKEY=null,need=true,mainKey=null;const inv=()=>need=true;
try{const k=localStorage.getItem('gtav-aes');if(k)AESKEY=Uint8Array.from(k.match(/../g).map(h=>parseInt(h,16)))}catch{}
// ---------- status / errors (never silent) ----------
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),3500)};
const status=(m,err)=>{const t=$('#stTxt');t.textContent=m;t.classList.toggle('err',!!err)};
function fail(e,where=''){console.error(e);const m=(e&&e.message)||String(e);status('⚠ '+m,true);toast(m);$('#errlog').textContent=`ข้อผิดพลาดล่าสุด ${where}\n${m}\n${((e&&e.stack)||'').split('\n').slice(0,4).join('\n')}`;$('#startErr').textContent='⚠ '+m}
addEventListener('error',e=>fail(e.error||e.message,'(window)'));addEventListener('unhandledrejection',e=>fail(e.reason,'(promise)'));
const busy=(on,m)=>{$('#busy').hidden=!on;if(m)$('#busyTxt').textContent=m};const tick=()=>new Promise(r=>setTimeout(r,30));
async function guard(msg,fn){busy(true,msg);await tick();try{return await fn()}catch(e){fail(e,msg)}finally{busy(false)}}
function download(bytes,name){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes]));a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
async function saveFile(bytes,name){const f=new File([bytes],name);try{if(navigator.canShare?.({files:[f]})){await navigator.share({files:[f]});return}}catch(e){if(e.name==='AbortError')return}download(bytes,name)}
// ---------- three.js: one canvas, four viewports ----------
const cv=$('#cv'),renderer=new THREE.WebGLRenderer({canvas:cv,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setScissorTest(true);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x0f1a36);
scene.add(new THREE.HemisphereLight(0xffffff,0x303a5a,1.7));const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(3,5,4);scene.add(sun);
const grid=new THREE.GridHelper(10,20,0x2f4a86,0x1a2a52);scene.add(grid);const world=new THREE.Group();scene.add(world);const loaded=new Map();
const V={};
function mk(id,cam,ortho){const el=$(`.vp[data-v=${id}]`),o=new OrbitControls(cam,el);o.enableDamping=false;o.addEventListener('change',inv);
 if(ortho){o.enableRotate=false;o.touches={ONE:THREE.TOUCH.PAN,TWO:THREE.TOUCH.DOLLY_PAN};o.mouseButtons={LEFT:THREE.MOUSE.PAN,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN}}
 return V[id]={id,el,cam,o,ortho,half:2,ptrs:new Set()}}
const persp=new THREE.PerspectiveCamera(50,1,.01,500);persp.position.set(2.5,1.6,3);mk('persp',persp,false);
for(const [id,up] of [['top',[0,0,-1]],['front',[0,1,0]],['left',[0,1,0]]]){const c=new THREE.OrthographicCamera(-2,2,2,-2,.01,1000);c.up.set(...up);c.position.set(id==='top'?0:id==='left'?-5:0,id==='top'?5:2,id==='front'?-5:0);c.lookAt(0,0,0);mk(id,c,true)}
const tc=new TransformControls(persp,V.persp.el);tc.setSize(1.1);scene.add(tc.getHelper());tc.getHelper().visible=false;tc.enabled=false;
tc.addEventListener('change',inv);tc.addEventListener('dragging-changed',e=>V.persp.o.enabled=!e.value);tc.addEventListener('objectChange',syncXf);
// undo/redo: every edit is a pair of functions
const undoS=[],redoS=[];const snap=o=>({o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});const apply=s=>{s.o.position.copy(s.p);s.o.quaternion.copy(s.q);s.o.scale.copy(s.s);syncXf();inv()};
const op=(u,r)=>{undoS.push({u,r});redoS.length=0};const xfOp=b=>{const a=snap(b.o);op(()=>apply(b),()=>apply(a))};
let before=null;tc.addEventListener('mouseDown',()=>{if(tc.object)before=snap(tc.object)});tc.addEventListener('mouseUp',()=>{if(before){xfOp(before);before=null}});
$('#undo').onclick=()=>{const o=undoS.pop();if(!o)return toast('ไม่มีให้ย้อนกลับ');o.u();redoS.push(o)};$('#redo').onclick=()=>{const o=redoS.pop();if(!o)return toast('ไม่มีให้ทำซ้ำ');o.r();undoS.push(o)};
function resize(){const r=cv.getBoundingClientRect();renderer.setSize(r.width,r.height,false);inv()}new ResizeObserver(resize).observe($('#views'));
function render(){const cr=cv.getBoundingClientRect(),H=cr.height;renderer.setViewport(0,0,cr.width,H);renderer.setScissor(0,0,cr.width,H);renderer.setClearColor(0x0a1020);renderer.clear();
 for(const v of Object.values(V)){const r=v.el.getBoundingClientRect();if(r.width<2||r.height<2)continue;const x=r.left-cr.left,y=H-(r.bottom-cr.top),a=r.width/r.height;
  if(v.ortho){v.cam.left=-v.half*a;v.cam.right=v.half*a;v.cam.top=v.half;v.cam.bottom=-v.half}else v.cam.aspect=a;v.cam.updateProjectionMatrix();
  renderer.setViewport(x,y,r.width,r.height);renderer.setScissor(x,y,r.width,r.height);renderer.render(scene,v.cam)}}
renderer.setAnimationLoop(()=>{if(need){need=false;render()}});
function frameAll(){const b=new THREE.Box3().setFromObject(world);if(b.isEmpty())return;const c=b.getCenter(new THREE.Vector3()),r=Math.max(b.getSize(new THREE.Vector3()).length()*.5,.3),d=r*3;grid.position.y=b.min.y;
 persp.position.copy(c).addScaledVector(new THREE.Vector3(.9,.55,1.1).normalize(),r*2.4);persp.near=r/100;persp.far=r*60;V.persp.o.target.copy(c);V.persp.o.update();
 for(const [id,dir] of [['top',[0,1,0]],['front',[0,0,-1]],['left',[-1,0,0]]]){const v=V[id];v.cam.position.copy(c).addScaledVector(new THREE.Vector3(...dir),d);v.o.target.copy(c);v.cam.zoom=1;v.half=r*1.15;v.cam.far=d*4;v.cam.lookAt(c);v.cam.updateProjectionMatrix();v.o.update()}inv()}
// ---------- helpers on parts ----------
const parts=()=>{const a=[];world.traverse(o=>{if(o.isMesh)a.push(o)});return a};
const rootOf=m=>{let p=m;while(p.parent&&p.parent!==world)p=p.parent;return p};
const nameOf=m=>m.userData.label||((rootOf(m).name||'').replace(/\.\w+$/,'')+' · '+m.name+(m.userData.tex?' ['+m.userData.tex+']':''));
const PAL=['#ef4444','#f97316','#facc15','#22c55e','#14b8a6','#3b82f6','#6366f1','#a855f7','#ec4899','#ffffff','#9ca3af','#111827'];
function palette(el,cb){PAL.forEach(c=>{const b=document.createElement('button');b.style.background=c;b.setAttribute('aria-label',c);b.onclick=()=>cb(c);el.appendChild(b)})}
const targets=()=>{if(!sel)return[];const g=$('#target .on').dataset.g;return g==='all'?parts():g==='group'?parts().filter(m=>rootOf(m)===rootOf(sel)):[sel]};
function paint(c,list=targets()){if(!list.length)return toast('แตะเลือกชิ้นส่วนก่อน');list.forEach(m=>{m.material.map=null;m.material.color.set(c);m.material.needsUpdate=true});$('#color').value=c;inv()}
palette($('#pal'),c=>paint(c));palette($('#popPal'),c=>paint(c,[sel]));$('#color').oninput=e=>paint(e.target.value);
$$('#target button').forEach(b=>b.onclick=()=>$$('#target button').forEach(x=>x.classList.toggle('on',x===b)));
$('#rough').oninput=e=>{targets().forEach(m=>m.material.roughness=+e.target.value);inv()};$('#metal').oninput=e=>{targets().forEach(m=>m.material.metalness=+e.target.value);inv()};
// decal image (uses the part's own UV layout)
let imgTargets=[];const askImg=l=>{if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');imgTargets=l;$('#imgIn').click()};$('#imgBtn').onclick=()=>askImg(targets());$('#popImg').onclick=()=>askImg([sel]);
$('#imgIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;await guard('กำลังใส่ลาย…',async()=>{const url=URL.createObjectURL(f),tex=await new THREE.TextureLoader().loadAsync(url);tex.flipY=false;tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(+$('#rep').value,+$('#rep').value);
 imgTargets.forEach(m=>{m.material.map=tex;m.material.color.set(0xffffff);m.material.needsUpdate=true});inv();status(`ใส่ลาย ${f.name} บน ${imgTargets.length} ชิ้น`)})};
$('#imgDel').onclick=()=>{targets().forEach(m=>{m.material.map=m.userData.gameMap||null;m.material.needsUpdate=true});inv()};$('#texBack').onclick=()=>{if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');targets().forEach(m=>{if(m.userData.gameMap){m.material.map=m.userData.gameMap;m.material.color.set(0xffffff);m.material.needsUpdate=true}});inv()};$('#rep').oninput=e=>{targets().forEach(m=>m.material.map?.repeat.set(+e.target.value,+e.target.value));inv()};
// ---------- viewport interaction ----------
const ray=new THREE.Raycaster(),pt=new THREE.Vector2();
const ndc=(v,e)=>{const r=v.el.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,v.cam)};
let drag=null,tap=null;const setAct=id=>$$('.vp').forEach(e=>e.classList.toggle('act',e.dataset.v===id));
for(const v of Object.values(V)){
 v.el.addEventListener('pointerdown',e=>{v.ptrs.add(e.pointerId);setAct(v.id);if(v.ptrs.size>1){tap=null;if(drag){drag=null;v.o.enabled=true}return}tap={x:e.clientX,y:e.clientY,t:Date.now()};
  if(v.ortho&&sel&&tool==='translate'){ndc(v,e);if(ray.intersectObject(sel,false).length){drag={v,id:e.pointerId,x:e.clientX,y:e.clientY,b:snap(sel)};v.o.enabled=false;e.stopImmediatePropagation()}}},true);
 v.el.addEventListener('pointermove',e=>{if(!drag||drag.v!==v||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  const r=v.el.getBoundingClientRect(),u=2*v.half/v.cam.zoom/r.height,R=new THREE.Vector3().setFromMatrixColumn(v.cam.matrixWorld,0),U=new THREE.Vector3().setFromMatrixColumn(v.cam.matrixWorld,1);
  const w=sel.getWorldPosition(new THREE.Vector3()).addScaledVector(R,dx*u).addScaledVector(U,-dy*u);sel.position.copy(sel.parent.worldToLocal(w));syncXf();inv();tap=null});
 const up=e=>{v.ptrs.delete(e.pointerId);if(drag&&drag.v===v&&e.pointerId===drag.id){xfOp(drag.b);drag=null;v.o.enabled=true;return}
  if(!tap||e.type==='pointercancel')return;const m=Math.hypot(e.clientX-tap.x,e.clientY-tap.y),dt=Date.now()-tap.t;tap=null;if(m>8||dt>400||tc.dragging)return;
  ndc(v,e);const hit=ray.intersectObjects(parts().filter(p=>p.visible),false)[0];select(hit?hit.object:null);if(hit)showPop(e.clientX,e.clientY)};
 v.el.addEventListener('pointerup',up);v.el.addEventListener('pointercancel',up)}
// ---------- tap popup ----------
function showPop(cx,cy){if(!sel)return;const r=$('#views').getBoundingClientRect(),p=$('#pop');p.hidden=false;$('#popName').value=nameOf(sel);
 p.style.left=Math.max(6,Math.min(cx-r.left+12,r.width-p.offsetWidth-6))+'px';p.style.top=Math.max(6,Math.min(cy-r.top+12,r.height-p.offsetHeight-70))+'px'}
const hidePop=()=>$('#pop').hidden=true;$('#popX').onclick=hidePop;
$('#popName').onchange=e=>{if(sel){sel.userData.label=e.target.value.trim()||undefined;renderParts();$('#selName').textContent=$('#selName2').textContent='ชิ้นส่วน: '+nameOf(sel)}};
$$('#pop [data-m]').forEach(b=>b.onclick=()=>setTool(b.dataset.m));$('#popHide').onclick=()=>{if(sel){sel.visible=false;select(null)}};
function delSel(){if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');const m=sel,par=m.parent,root=rootOf(m),key=root.userData.key,gi=m.userData.geom;
 const mark=on=>{if(!key||gi===undefined)return;let s=project.del.get(key);if(!s)project.del.set(key,s=new Set());on?s.add(gi):s.delete(gi)};
 par.remove(m);mark(true);select(null);op(()=>{par.add(m);mark(false);renderParts();inv()},()=>{par.remove(m);mark(true);if(sel===m)select(null);renderParts();inv()});renderParts();inv();
 status('ลบ '+nameOf(m)+' แล้ว'+(key?' — จะถูกเขียนลงไฟล์ตอนกดบันทึก':' (ไฟล์จากเครื่อง: ลบเฉพาะในแอป)')+' • ย้อนกลับได้')}
$('#popDel').onclick=$('#delBtn').onclick=delSel;
// ---------- tools & transform ----------
function setTool(t){tool=t;$$('#dock [data-m],#pop [data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===t));const h=tc.getHelper();
 if(t==='select'||!sel){tc.detach();h.visible=false;tc.enabled=false}else{tc.setMode(t);tc.attach(sel);h.visible=true;tc.enabled=true}
 $('#hint').textContent={select:'แตะชิ้นส่วนเพื่อดูชื่อและแก้ไข • 1 นิ้ว: หมุน • 2 นิ้ว: เลื่อน/ซูม',translate:'ลากลูกศรใน 3D หรือลากชิ้นในมุมบน/หน้า/ซ้าย',rotate:'ลากวงแหวนในมุมมอง 3D',scale:'ลากกล่องในมุมมอง 3D'}[t];inv()}
$$('#dock [data-m]').forEach(b=>b.onclick=()=>{if(!sel&&b.dataset.m!=='select')toast('แตะเลือกชิ้นส่วนก่อน');setTool(b.dataset.m)});$('#colBtn').onclick=()=>ptab('mat');
function select(o){if(sel?.material?.emissive)sel.material.emissive.setHex(0);sel=o;if(o)o.material.emissive?.setHex(0x12306e);else hidePop();
 setTool(tool);$('#selName').textContent=$('#selName2').textContent=o?'ชิ้นส่วน: '+nameOf(o):'ยังไม่ได้เลือกชิ้นส่วน';
 if(o?.material){$('#color').value='#'+o.material.color.getHexString();$('#rough').value=o.material.roughness??.5;$('#metal').value=o.material.metalness??0}if(o)status('เลือก: '+nameOf(o));syncXf();renderParts();inv()}
const D=Math.PI/180,xfIn=[];
(function(){const g=$('#xfGrid');for(const [lab,k] of [['ตำแหน่ง','p'],['หมุน°','r'],['ขนาด','s']]){g.insertAdjacentHTML('beforeend',`<span class="muted">${lab}</span>`);
 for(let i=0;i<3;i++){const inp=document.createElement('input');inp.type='number';inp.step=k==='r'?'1':'0.01';inp.inputMode='decimal';inp.dataset.k=k;inp.dataset.i=i;xfIn.push(inp);g.appendChild(inp);
  inp.onchange=()=>{if(!sel)return;const b=snap(sel),f=k=>xfIn.filter(x=>x.dataset.k===k).map(x=>parseFloat(x.value)||0);
   if(k==='p')sel.position.set(...f('p'));if(k==='r'){const r=f('r');sel.rotation.set(r[0]*D,r[1]*D,r[2]*D)}if(k==='s')sel.scale.set(...f('s').map(v=>v||1));xfOp(b);syncXf();inv()}}}})();
function syncXf(){xfIn.forEach(x=>{if(!sel){x.value='';return}const i=+x.dataset.i,v=x.dataset.k==='p'?sel.position.getComponent(i):x.dataset.k==='s'?sel.scale.getComponent(i):[sel.rotation.x,sel.rotation.y,sel.rotation.z][i]/D;x.value=(+v.toFixed(3)).toString()})}
$('#reset').onclick=()=>{if(!sel)return;const b=snap(sel);sel.position.set(0,0,0);sel.quaternion.identity();sel.scale.set(1,1,1);xfOp(b);syncXf();inv()};
$('#layoutBtn').onclick=()=>{$('#views').classList.toggle('single');inv()};$$('.exp').forEach(b=>b.onclick=e=>{e.stopPropagation();setAct(b.closest('.vp').dataset.v);$('#views').classList.toggle('single');inv()});
// ---------- scene content: main model + added parts ----------
function updateSub(){let p=0,v=0;parts().forEach(m=>{p++;v+=m.geometry.attributes.position.count});$('#sub').textContent=`${world.children.length} ไฟล์ • ${p} ชิ้น • ${v.toLocaleString()} จุดยอด`}
function clearWorld(){select(null);world.children.slice().forEach(r=>{world.remove(r);r.traverse(o=>{o.geometry?.dispose()})});loaded.clear();undoS.length=redoS.length=0}
function attach(root,key){root.userData.key=key.startsWith('local:')?null:key;const ds=root.userData.key&&project.del.get(root.userData.key);if(ds?.size)[...root.children].forEach(m=>{if(ds.has(m.userData.geom))root.remove(m)});world.add(root);loaded.set(key,root);$('#start').hidden=true;updateSub();renderParts();inv()}
function removeRoot(root){if(sel&&rootOf(sel)===root)select(null);world.remove(root);for(const [k,r] of loaded)if(r===root)loaded.delete(k);op(()=>{world.add(root);renderParts();updateSub();inv()},()=>{world.remove(root);renderParts();updateSub();inv()});updateSub();renderParts();renderFiles();inv()}
async function makeRoot(file,buf){const x=file.name.split('.').pop().toLowerCase();
 if(x==='yft')return(await buildYft(new Uint8Array(buf),file.name)).root;let o;
 if(x==='glb'||x==='gltf')o=(await new GLTFLoader().parseAsync(buf,'')).scene;else if(x==='obj')o=new OBJLoader().parse(new TextDecoder().decode(buf));
 else if(x==='stl')o=new THREE.Mesh(new STLLoader().parse(buf),new THREE.MeshStandardMaterial({color:0xb7bfd2}));else throw new Error('ไม่รองรับไฟล์ .'+x);
 const g=new THREE.Group();g.name=file.name;g.add(o);return g}
async function yftFromRpf(key){const bytes=await project.extract(key);let tp=null;try{status('กำลังอ่านพื้นผิว (.ytd)…');tp=await project.textureProvider(key)}catch(e){console.warn(e)}
 const {root,stats}=await buildYft(bytes,key.split('>').pop(),tp);root.userData.tex=stats.textures;return root}
async function loadMain(key){await guard('กำลังแปลงโมเดล…',async()=>{status('กำลังอ่าน '+key.split('>').pop()+' …');const root=await yftFromRpf(key);clearWorld();mainKey=key;attach(root,key);$('#title').textContent=project.name+' › '+root.name;setTool('select');frameAll();ptab('scene');status('โหลดแล้ว: '+$('#sub').textContent+' • พื้นผิวจากเกม '+(root.userData.tex||0)+' แบบ')})}
async function toggleModel(key){if(loaded.has(key))return removeRoot(loaded.get(key));await guard('กำลังเพิ่มอะไหล่…',async()=>{const root=await yftFromRpf(key);attach(root,key);if(world.children.length===1)frameAll();status('เพิ่ม '+root.name+' แล้ว')});renderFiles();renderAdd()}
async function addLocal(file){await guard('กำลังเพิ่มไฟล์…',async()=>{const root=await makeRoot(file,await file.arrayBuffer());attach(root,'local:'+file.name+':'+Date.now());if(world.children.length===1)frameAll();status('เพิ่ม '+file.name+' แล้ว')})}
async function openAny(file){const x=file.name.split('.').pop().toLowerCase();
 if(x==='rpf'){await guard('กำลังเปิด RPF…',async()=>{await project.open(file,AESKEY);$('#title').textContent=file.name;busy(true,'กำลังหารถใน RPF…');await tick();
  models=await project.scanModels('',project.root,[],k=>$('#busyTxt').textContent='ตรวจ '+k);cur='';renderFiles();status(`${project.root.files.length} ไฟล์ • พบ ${models.length} โมเดล YFT`);
  if(models.length){busy(false);await loadMain(models[0].key)}else{ptab('files');toast('ไม่พบไฟล์ .yft ใน RPF นี้')}});return}
 await guard('กำลังเปิดไฟล์…',async()=>{const root=await makeRoot(file,await file.arrayBuffer());clearWorld();attach(root,'local:'+file.name);$('#title').textContent=file.name;setTool('select');frameAll()})}
// ---------- panels ----------
function ptab(t){$$('#ptabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));$$('.pane').forEach(p=>p.hidden=p.id!=='p-'+t);if(t==='out')renderOut()}$$('#ptabs button').forEach(b=>b.onclick=()=>ptab(b.dataset.t));$('#expBtn').onclick=()=>ptab('out');
function renderParts(){const q=($('#pq').value||'').toLowerCase(),box=$('#parts');box.innerHTML='';if(!world.children.length){box.innerHTML='<p class="muted">ยังไม่มีโมเดล</p>';return}
 world.children.forEach(root=>{const list=[];root.traverse(o=>{if(o.isMesh&&nameOf(o).toLowerCase().includes(q))list.push(o)});if(!list.length&&q)return;
  const h=document.createElement('div');h.className='ghead';h.innerHTML=`<span>${esc(root.name||'ไม่มีชื่อ')} (${list.length})</span>`;
  const eye=document.createElement('button');eye.textContent=root.visible?'👁':'🚫';eye.onclick=()=>{root.visible=!root.visible;renderParts();inv()};h.appendChild(eye);
  if(loaded.get(mainKey)!==root){const x=document.createElement('button');x.textContent='🗑';x.onclick=()=>removeRoot(root);h.appendChild(x)}box.appendChild(h);
  list.forEach(p=>{const d=document.createElement('div');d.className='item'+(p===sel?' sel':'');d.innerHTML=`<div><b>${esc(nameOf(p))}</b><small>${p.geometry.index?p.geometry.index.count/3|0:0} สามเหลี่ยม</small></div>`;d.onclick=()=>select(p);
   const e=document.createElement('button');e.textContent=p.visible?'👁':'🚫';e.onclick=ev=>{ev.stopPropagation();p.visible=!p.visible;if(!p.visible&&p===sel)select(null);else{renderParts();inv()}};d.appendChild(e);box.appendChild(d)})})}
$('#pq').oninput=renderParts;$('#showAll').onclick=()=>{parts().forEach(p=>p.visible=true);world.children.forEach(r=>r.visible=true);renderParts();inv()};$('#hideAll').onclick=()=>{select(null);parts().forEach(p=>p.visible=false);renderParts();inv()};
let renderTok=0;function renderFiles(){const my=++renderTok,mbox=$('#models');mbox.innerHTML='';
 if(models.length){mbox.insertAdjacentHTML('beforeend','<h3>รถ / โมเดลที่พบ</h3>');models.forEach(m=>{const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(m.name)}${m.hi?'<span class="tag">hi</span>':''}</b><small>${esc(m.where)} • ${kb(m.size)}</small></div>`;
  const a=document.createElement('button');a.textContent='เปิด';a.onclick=()=>loadMain(m.key);const b=document.createElement('button');b.textContent=loaded.has(m.key)?'นำออก':'เพิ่ม';b.onclick=()=>toggleModel(m.key);d.append(a,b);mbox.appendChild(d)})}
 const list=$('#list');list.innerHTML='';if(!project.root)return;
 (async()=>{const arc=await project.archiveOf(cur?cur.slice(0,-1):'');if(my!==renderTok)return;const q=$('#q').value.toLowerCase(),crumb=$('#crumb');crumb.innerHTML=`<h3>ไฟล์ทั้งหมด${cur?' › '+esc(cur.slice(0,-1).replace(/>/g,' › ')):''}</h3>`;
  if(cur){const up=document.createElement('button');up.textContent='↰ ชั้นนอก';up.onclick=()=>{const i=cur.slice(0,-1).lastIndexOf('>');cur=i<0?'':cur.slice(0,i+1);renderFiles()};crumb.appendChild(up)}
  arc.files.filter(f=>f.path.toLowerCase().includes(q)).slice(0,300).forEach(f=>{const key=cur+f.path,x=f.name.split('.').pop().toLowerCase(),edited=project.edits.has(key),d=document.createElement('div');d.className='item';
   d.innerHTML=`<div><b>${esc(f.name)}${edited?'<span class="tag">แก้แล้ว</span>':''}</b><small>${esc(f.path)} • ${kb(f.size||f.usize)}</small></div>`;const add=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;d.appendChild(b)};
   if(x==='rpf')add('เปิด',()=>{cur=key+'>';renderFiles()});if(x==='yft'){add('ดู',()=>loadMain(key));add(loaded.has(key)?'นำออก':'เพิ่ม',()=>toggleModel(key))}
   add('บันทึก',()=>guard('กำลังแตกไฟล์…',async()=>saveFile(await project.extract(key),f.name)));add('แทนที่',()=>{replKey=key;$('#replIn').click()});list.appendChild(d)})})().catch(e=>fail(e,'ไฟล์'))}
$('#q').oninput=renderFiles;let replKey=null;$('#replIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!replKey)return;project.replace(replKey,new Uint8Array(await f.arrayBuffer()));toast('แทนที่ '+replKey.split('>').pop()+' ด้วย '+f.name);renderFiles()};
// add-parts dialog
function renderAdd(){const box=$('#addList');box.innerHTML='';if(!models.length)box.innerHTML='<p class="muted">ยังไม่ได้เปิด RPF — ใช้ปุ่ม “จากไฟล์ในเครื่อง” หรือเปิด dlc.rpf ก่อน</p>';
 models.forEach(m=>{const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(m.name)}${m.hi?'<span class="tag">hi</span>':''}</b><small>${esc(m.where)} • ${kb(m.size)}</small></div>`;const b=document.createElement('button');b.textContent=loaded.has(m.key)?'นำออก':'เพิ่ม';b.onclick=()=>toggleModel(m.key);d.appendChild(b);box.appendChild(d)})}
$('#addBtn').onclick=()=>{renderAdd();$('#addDlg').hidden=false};$('#addX').onclick=()=>$('#addDlg').hidden=true;$('#addLocal').onclick=()=>$('#addIn').click();$('#addIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)addLocal(f)};
$('#addAll').onclick=async()=>{for(const m of models)if(!m.hi&&!loaded.has(m.key))await toggleModel(m.key);renderAdd()};
// export
function renderOut(){if(!project.root){$('#editInfo').textContent='เปิดไฟล์ .rpf ก่อนจึงจะบันทึกเป็น dlc.rpf ได้';return}
 const L=[];for(const [k,s] of project.del)if(s.size)L.push(`• ลบ ${s.size} ชิ้นใน ${esc(k.split('>').pop())} (รวมไฟล์ _hi คู่กันถ้ามี)`);for(const k of project.edits.keys())L.push('• แทนที่ '+esc(k.replace(/>/g,' › ')));
 $('#editInfo').innerHTML=L.length?'จะบันทึกการแก้ไขเหล่านี้ลง dlc.rpf:<br>'+L.join('<br>'):'ยังไม่มีการแก้ไข — จะบันทึกเหมือนไฟล์เดิม'}
$('#saveRpf').onclick=()=>{if(!project.root)return toast('ยังไม่ได้เปิด RPF');guard('กำลังสร้าง dlc.rpf…',async()=>{status('กำลังแก้ไฟล์ YFT และบีบอัด…');await tick();const rep=await project.applyDeletions(project.del);const b=await project.exportBytes();await saveFile(b,'dlc.rpf');
 status(`สร้าง dlc.rpf แล้ว (${kb(b.length)})`+(rep.length?' • '+rep.map(r=>r.skipped?`${r.key.split('>').pop()} ข้าม (${r.skipped})`:`${r.key.split('>').pop()} ลบ ${r.removed} ชิ้น`).join(', '):''))})};
$('#saveGlb').onclick=()=>{if(!world.children.length)return toast('ยังไม่มีโมเดล');guard('กำลังส่งออก GLB…',async()=>{const buf=await new Promise((ok,no)=>new GLTFExporter().parse(world,ok,no,{binary:true}));await saveFile(new Uint8Array(buf),'momday-model.glb')})};
const pick=()=>$('#fileIn').click();$('#openBtn').onclick=pick;$('#startBtn').onclick=pick;$('#fileIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openAny(f)};
$('#keyBtn').onclick=()=>$('#keyIn').click();$('#keyIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const buf=new Uint8Array(await f.arrayBuffer()),t=new TextDecoder().decode(buf).replace(/\s|0x/gi,'');
 AESKEY=/^[0-9a-f]{64}$/i.test(t)?Uint8Array.from(t.match(/../g).map(h=>parseInt(h,16))):buf.length===32?buf:null;if(!AESKEY)throw new Error('AES key ต้องเป็นไฟล์ 32 ไบต์ หรือข้อความ hex 64 ตัว');
 localStorage.setItem('gtav-aes',[...AESKEY].map(b=>b.toString(16).padStart(2,'0')).join(''));toast('บันทึก AES key ในเครื่องนี้แล้ว — เปิด RPF ใหม่อีกครั้ง')}catch(x){fail(x,'AES key')}};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});setTool('select');resize();renderParts();
