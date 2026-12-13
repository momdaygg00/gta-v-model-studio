/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {Project} from './project.js';
import {buildYft} from './yft-view.js';
import {buildSa} from './sa-view.js';
import {parseTxd,parseDff} from './rw.js';
import {readSkeleton,applyPoseByName,POSE_BONES,POSE_LABEL,objPos,localOf} from './pose.js';
import {prepareSa,convertToYft,buildSaYtd,vehicleKind,probeBase,alignGroups,limitTextures,ytdSlotCount,autoMatchImages,mergeTxd} from './sa2yft.js';
import {allDonors,saveUserDonor,findMainYft} from './donors.js';
import {initTexUI} from './texui.js';
import {buildAddonPack,safeModelName} from './addon.js';
import {buildYtd,txdToYtdTextures} from './ytdwrite.js';
import {keepOnlyGeoms} from './edit.js';
import {uvMask,fillMasked,stamp} from './paint.js';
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
function paint(c,list=targets()){if(!list.length)return toast('แตะเลือกชิ้นส่วนก่อน');let nt=0;list.forEach(m=>{if(!texPaint(m,c)){nt++;m.material.map=null;m.material.color.set(c);m.material.needsUpdate=true}});if(nt)toast(nt+' ชิ้นไม่มีพื้นผิวจากเกม — สีที่เห็นเป็นตัวอย่างในแอพเท่านั้น จะไม่ถูกบันทึกลงไฟล์');$('#color').value=c;inv()}
palette($('#pal'),c=>paint(c));palette($('#popPal'),c=>paint(c,[sel]));$('#color').oninput=e=>paint(e.target.value);
$$('#target button').forEach(b=>b.onclick=()=>$$('#target button').forEach(x=>x.classList.toggle('on',x===b)));
$('#rough').oninput=e=>{targets().forEach(m=>m.material.roughness=+e.target.value);inv()};$('#metal').oninput=e=>{targets().forEach(m=>m.material.metalness=+e.target.value);inv()};
// decal image (uses the part's own UV layout)
$('#texBack').onclick=()=>{if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');targets().forEach(m=>{const info=infoOf(m);if(info){info.log=info.log.filter(e=>e.mesh!==m);if(info.orig)replay(info)}else if(m.userData.gameMap){m.material.map=m.userData.gameMap;m.material.color.set(0xffffff);m.material.needsUpdate=true}});inv()};
// ---------- viewport interaction ----------
const ray=new THREE.Raycaster(),pt=new THREE.Vector2();
const ndc=(v,e)=>{const r=v.el.getBoundingClientRect();pt.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(pt,v.cam)};
let drag=null,tap=null;const setAct=id=>$$('.vp').forEach(e=>e.classList.toggle('act',e.dataset.v===id));
let sdrag=null,sdt=0; // dragging a sticker that is already placed
for(const v of Object.values(V)){
 v.el.addEventListener('pointerdown',e=>{v.ptrs.add(e.pointerId);setAct(v.id);if(v.ptrs.size>1){tap=null;if(drag){drag=null;v.o.enabled=true}return}tap={x:e.clientX,y:e.clientY,t:Date.now()};if(POSE.open&&poseDown(v,e)){tap=null;e.stopImmediatePropagation();return}if(stk.on&&stk.entry&&stk.entry.mesh.parent){ndc(v,e);if(ray.intersectObject(stk.entry.mesh,false)[0]){sdrag={v,id:e.pointerId};try{v.el.setPointerCapture(e.pointerId)}catch{}v.o.enabled=false;tap=null;e.stopImmediatePropagation();return}}
  if(sel&&((v.ortho&&tool==='translate')||tool==='free')){ndc(v,e);const hit=ray.intersectObject(sel,false)[0];if(hit){drag={v,id:e.pointerId,x:e.clientX,y:e.clientY,b:snap(sel),free:tool==='free'};
   if(drag.free){const n=new THREE.Vector3();v.cam.getWorldDirection(n);drag.plane=new THREE.Plane().setFromNormalAndCoplanarPoint(n,hit.point);drag.start=hit.point.clone();drag.wp=sel.getWorldPosition(new THREE.Vector3())}
   try{v.el.setPointerCapture(e.pointerId)}catch{}v.o.enabled=false;e.stopImmediatePropagation()}}},true);
 v.el.addEventListener('pointermove',e=>{if(!drag||drag.v!==v||e.pointerId!==drag.id)return;
  if(drag.free){ndc(v,e);const p=new THREE.Vector3();if(ray.ray.intersectPlane(drag.plane,p)){const w=drag.wp.clone().add(p.sub(drag.start));sel.position.copy(sel.parent.worldToLocal(w));syncXf();inv()}tap=null;return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
  const r=v.el.getBoundingClientRect(),u=2*v.half/v.cam.zoom/r.height,R=new THREE.Vector3().setFromMatrixColumn(v.cam.matrixWorld,0),U=new THREE.Vector3().setFromMatrixColumn(v.cam.matrixWorld,1);
  const w=sel.getWorldPosition(new THREE.Vector3()).addScaledVector(R,dx*u).addScaledVector(U,-dy*u);sel.position.copy(sel.parent.worldToLocal(w));syncXf();inv();tap=null});
 const up=e=>{v.ptrs.delete(e.pointerId);if(pdrag&&pdrag.v===v&&e.pointerId===pdrag.id){pdrag=null;v.o.enabled=true;return}if(sdrag&&sdrag.v===v&&e.pointerId===sdrag.id){sdrag=null;v.o.enabled=true;return}if(drag&&drag.v===v&&e.pointerId===drag.id){xfOp(drag.b);drag=null;v.o.enabled=true;return}
  if(!tap||e.type==='pointercancel')return;const m=Math.hypot(e.clientX-tap.x,e.clientY-tap.y),dt=Date.now()-tap.t;tap=null;if(m>8||dt>400||tc.dragging)return;
  ndc(v,e);const hit=ray.intersectObjects(parts().filter(p=>p.visible),false)[0];if(stk.on&&hit){placeSticker(hit);return}select(hit?hit.object:null);if(hit)showPop(e.clientX,e.clientY)};
 v.el.addEventListener('pointerup',up);v.el.addEventListener('pointercancel',up);
 v.el.addEventListener('pointermove',e=>{if(pdrag&&pdrag.v===v&&e.pointerId===pdrag.id)poseMove(v,e)});v.el.addEventListener('pointermove',e=>{if(!sdrag||sdrag.v!==v||e.pointerId!==sdrag.id||!stk.entry)return;const t=performance.now();if(t-sdt<40)return;sdt=t;ndc(v,e);const hit=ray.intersectObject(stk.entry.mesh,false)[0];if(hit&&hit.uv)placeSticker(hit)})}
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
let modsDir=null,tgtTouched=false;const mainDir=()=>mainKey?mainKey.slice(0,Math.max(mainKey.lastIndexOf('>'),mainKey.lastIndexOf('/'))+1):'';
const destDir=()=>cur||modsDir||mainDir();
// finds the modkit of the main vehicle (carvariations.meta -> carcols.meta) and the archive that holds its parts; works for any vehicle mod
async function detectMods(){modsDir=null;if(!project.root||!mainKey)return null;try{const info=await project.modkitInfo(mainKey);if(!info)return null;
 const names=new Set(info.mods.map(m=>m.modelName.toLowerCase())),cnt=new Map();
 for(const m of models){if(!names.has(m.name.replace(/\.\w+$/,'').toLowerCase()))continue;const v=m.where==='(ราก)'?'':m.where.replace(/ › /g,'>')+'>';cnt.set(v,(cnt.get(v)||0)+1)}
 let best=null,n=0;for(const [v,c] of cnt)if(c>n){best=v;n=c}modsDir=best;info.dir=best;return info}catch(e){console.warn(e);return null}}
const queueReg=(key,force)=>{if(!/\.yft$/i.test(key)||/_hi\.yft$/i.test(key))return false;if(!force&&!$('#addReg').checked)return false;project.pendingMods.set(key,{tmpl:$('#addTmpl').value||''});return true};
const extOf=n=>((String(n).match(/\.(yft|ydr|ydd)$/i)||[])[1]||'yft').toLowerCase(),safe=s=>String(s).replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'');let pend=null;
async function exportParts(root,meshes,label){const key=root.userData.key,bytes=key?await project.extract(key):root.userData.src;if(!bytes)return toast('ส่งออกเป็นไฟล์โมเดลได้เฉพาะชิ้นที่มาจากไฟล์ .yft / .ydr / .ydd');
 const keep=new Set(meshes.map(m=>m.userData.geom).filter(g=>g!==undefined));if(!keep.size)return toast('ไม่มีชิ้นส่วนที่จะส่งออก');const ext=extOf(root.name);
 await guard('กำลังสร้างไฟล์ .'+ext+'…',async()=>{const r=await keepOnlyGeoms(bytes,keep);pend={bytes:r.bytes,name:`${safe((root.name||'part').replace(/\.\w+$/,''))}_${label}.${ext}`};$('#expName').value=pend.name;
  $('#expInfo').textContent=`${r.kept} ชิ้น • ${kb(r.bytes.length)} • ปลายทางใน RPF: ${destDir()?destDir().replace(/[>\/]$/,'').replace(/>/g,' › '):'ราก'}`;$('#expRpf').disabled=!project.root;$('#expDlg').hidden=false})}
$('#popExp').onclick=()=>{if(sel)exportParts(rootOf(sel),[sel],safe(sel.userData.label||'')||('part'+sel.userData.geom))};$('#expX').onclick=()=>$('#expDlg').hidden=true;
$('#expSave').onclick=async()=>{if(!pend)return;await saveFile(pend.bytes,$('#expName').value.trim()||pend.name);status('บันทึก '+($('#expName').value||pend.name)+' แล้ว')};
$('#expRpf').onclick=()=>{if(!pend||!project.root)return;const n=$('#expName').value.trim()||pend.name;const dd=destDir();project.replace(dd+n,pend.bytes);const rg=modsDir!==null&&dd===modsDir&&queueReg(dd+n,true);$('#expDlg').hidden=true;renderFiles();renderOut();toast('เพิ่ม '+n+' เข้า RPF แล้ว'+(rg?' (จะลงทะเบียนเป็นอะไหล่ใหม่ใน carcols.meta ให้อัตโนมัติ)':'')+' — กด “บันทึกเป็น dlc.rpf” ที่แท็บบันทึก')};
// ---------- tools & transform ----------
function setTool(t){tool=t;$$('#dock [data-m],#pop [data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===t));const h=tc.getHelper();
 if(t==='select'||t==='free'||!sel){tc.detach();h.visible=false;tc.enabled=false}else{tc.setMode(t);tc.attach(sel);h.visible=true;tc.enabled=true}
 $('#hint').textContent={select:'แตะชิ้นส่วนเพื่อดูชื่อและแก้ไข • 1 นิ้ว: หมุน • 2 นิ้ว: เลื่อน/ซูม',translate:'ลากลูกศรใน 3D หรือลากชิ้นในมุมบน/หน้า/ซ้าย',rotate:'ลากวงแหวนในมุมมอง 3D',free:'✋ แตะค้างที่ชิ้นส่วนแล้วลากไปตามนิ้วได้เลย (ทุกมุมมอง) • แตะที่ว่างเพื่อหมุนมุมกล้อง',scale:'ลากกล่องในมุมมอง 3D'}[t];inv()}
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
function clearWorld(){poseDispose();select(null);world.children.slice().forEach(r=>{world.remove(r);r.traverse(o=>{o.geometry?.dispose()})});loaded.clear();undoS.length=redoS.length=0}
function attach(root,key){root.userData.key=key.startsWith('local:')?null:key;const ds=root.userData.key&&project.del.get(root.userData.key);if(ds?.size)[...root.children].forEach(m=>{if(ds.has(m.userData.geom))root.remove(m)});world.add(root);loaded.set(key,root);$('#start').hidden=true;updateSub();renderParts();inv()}
function removeRoot(root){if(sel&&rootOf(sel)===root)select(null);world.remove(root);for(const [k,r] of loaded)if(r===root)loaded.delete(k);op(()=>{world.add(root);renderParts();updateSub();inv()},()=>{world.remove(root);renderParts();updateSub();inv()});updateSub();renderParts();renderFiles();inv()}
async function makeRoot(file,buf){const x=file.name.split('.').pop().toLowerCase();
 if(x==='yft'||x==='ydr'||x==='ydd'){const u=new Uint8Array(buf),r=(await buildYft(u,file.name)).root;r.userData.src=u;return r}let o;
 if(x==='glb'||x==='gltf')o=(await new GLTFLoader().parseAsync(buf,'')).scene;else if(x==='obj')o=new OBJLoader().parse(new TextDecoder().decode(buf));
 else if(x==='stl')o=new THREE.Mesh(new STLLoader().parse(buf),new THREE.MeshStandardMaterial({color:0xb7bfd2}));else throw new Error('ไม่รองรับไฟล์ .'+x);
 const g=new THREE.Group();g.name=file.name;g.add(o);return g}
async function yftFromRpf(key){const bytes=await project.extract(key);let tp=null;try{status('กำลังอ่านพื้นผิว (.ytd)…');tp=await project.textureProvider(key)}catch(e){console.warn(e)}
 const {root,stats}=await buildYft(bytes,key.split('>').pop(),tp);root.userData.tex=stats.textures;root.userData.key=key;
 const ms=project.texMisses;texNote=ms&&ms.size?`\n\nพื้นผิวที่โหลดไม่ได้ ${ms.size} แบบ (ชิ้นนั้นจะเป็นสีเทา):\n`+[...ms].map(([n,r])=>'• '+n+' — '+r).join('\n'):'';if(texNote)toast(`พื้นผิวโหลดไม่ได้ ${ms.size} แบบ — ดูรายละเอียดที่แท็บไฟล์`);return root}
async function loadMain(key){await guard('กำลังแปลงโมเดล…',async()=>{status('กำลังอ่าน '+key.split('>').pop()+' …');const root=await yftFromRpf(key);clearWorld();mainKey=key;modsDir=null;attach(root,key);$('#title').textContent=project.name+' › '+root.name;setTool('select');frameAll();ptab('scene');detectMods();status('โหลดแล้ว: '+$('#sub').textContent+' • พื้นผิวจากเกม '+(root.userData.tex||0)+' แบบ')})}
async function toggleModel(key){if(loaded.has(key))return removeRoot(loaded.get(key));await guard('กำลังเพิ่มอะไหล่…',async()=>{const root=await yftFromRpf(key);attach(root,key);if(world.children.length===1)frameAll();status('เพิ่ม '+root.name+' แล้ว')});renderFiles();renderAdd()}
async function addLocal(file){await guard('กำลังเพิ่มไฟล์…',async()=>{const root=await makeRoot(file,await file.arrayBuffer());attach(root,'local:'+file.name+':'+Date.now());if(world.children.length===1)frameAll();
 let note='';const gta=/\.(yft|ydr|ydd)$/i.test(file.name);
 if(project.root&&mainKey&&gta&&root.userData.src){const pk=($('#addTarget').value||destDir())+file.name,had=!project.isNew(pk);project.replace(pk,root.userData.src);root.userData.packKey=pk;const rg=queueReg(pk);renderOut();note=' • จะเขียนลงแพ็กที่ '+pk.replace(/>/g,' › ')+(had?' (แทนที่ไฟล์เดิม)':'')+(rg?' และลงทะเบียนใน carcols.meta':'')+' ตอนกดบันทึก'}
 else if(project.root&&!gta)note=' • ไฟล์ .'+file.name.split('.').pop()+' ดูได้ในแอปเท่านั้น ไม่ถูกบันทึกลง dlc.rpf (ต้องแปลงเป็น .yft ก่อน)';
 status('เพิ่ม '+file.name+' แล้ว'+note);if(note)toast(note.slice(3))})}
async function openAny(file){const x=file.name.split('.').pop().toLowerCase();
 if(x==='rpf'){await guard('กำลังเปิด RPF…',async()=>{await project.open(file,AESKEY);$('#title').textContent=file.name;busy(true,'กำลังหารถใน RPF…');await tick();
  project.scanLog=[];models=await project.scanModels('',project.root,[],k=>$('#busyTxt').textContent='ตรวจ '+k);cur='';renderFiles();status(`${project.root.files.length} ไฟล์ • พบ ${models.length} โมเดล YFT`);
  if(models.length){busy(false);await loadMain(models[0].key)}else{ptab('files');toast('ไม่พบไฟล์ .yft ใน RPF นี้')}});return}
 await guard('กำลังเปิดไฟล์…',async()=>{const root=await makeRoot(file,await file.arrayBuffer());clearWorld();attach(root,'local:'+file.name);$('#title').textContent=file.name;setTool('select');frameAll()})}
// ---------- panels ----------
function ptab(t){$$('#ptabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));$$('.pane').forEach(p=>p.hidden=p.id!=='p-'+t);if(t==='out')renderOut()}$$('#ptabs button').forEach(b=>b.onclick=()=>ptab(b.dataset.t));$('#expBtn').onclick=()=>ptab('out');
function renderParts(){const q=($('#pq').value||'').toLowerCase(),box=$('#parts');box.innerHTML='';if(!world.children.length){box.innerHTML='<p class="muted">ยังไม่มีโมเดล</p>';return}
 world.children.forEach(root=>{const list=[];root.traverse(o=>{if(o.isMesh&&nameOf(o).toLowerCase().includes(q))list.push(o)});if(!list.length&&q)return;
  const h=document.createElement('div');h.className='ghead';h.innerHTML=`<span>${esc(root.name||'ไม่มีชื่อ')} (${list.length})</span>`;
  const eye=document.createElement('button');eye.textContent=root.visible?'👁':'🚫';eye.onclick=()=>{root.visible=!root.visible;renderParts();inv()};h.appendChild(eye);
  const sv=document.createElement('button');sv.textContent='💾';sv.title='ส่งออกชิ้นที่แสดงอยู่เป็นไฟล์โมเดล';sv.onclick=()=>exportParts(root,list.filter(m=>m.visible),'selected');h.appendChild(sv);
  if(loaded.get(mainKey)!==root){const x=document.createElement('button');x.textContent='🗑';x.onclick=()=>removeRoot(root);h.appendChild(x)}box.appendChild(h);
  list.forEach(p=>{const d=document.createElement('div');d.className='item'+(p===sel?' sel':'');d.innerHTML=`<div><b>${esc(nameOf(p))}</b><small>${p.geometry.index?p.geometry.index.count/3|0:0} สามเหลี่ยม</small></div>`;d.onclick=()=>select(p);
   const e=document.createElement('button');e.textContent=p.visible?'👁':'🚫';e.onclick=ev=>{ev.stopPropagation();p.visible=!p.visible;if(!p.visible&&p===sel)select(null);else{renderParts();inv()}};d.appendChild(e);box.appendChild(d)})})}
$('#pq').oninput=renderParts;$('#showAll').onclick=()=>{parts().forEach(p=>p.visible=true);world.children.forEach(r=>r.visible=true);renderParts();inv()};$('#hideAll').onclick=()=>{select(null);parts().forEach(p=>p.visible=false);renderParts();inv()};
let renderTok=0;function renderFiles(){const my=++renderTok,mbox=$('#models');mbox.innerHTML='';
 if(models.length){mbox.insertAdjacentHTML('beforeend','<h3>รถ / โมเดลที่พบ</h3>');models.slice(0,40).forEach(m=>{const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(m.name)}${m.hi?'<span class="tag">hi</span>':''}${m.kind!=='yft'?`<span class="tag">${m.kind}</span>`:''}</b><small>${esc(m.where)} • ${kb(m.size)}</small></div>`;
  const a=document.createElement('button');a.textContent='เปิด';a.onclick=()=>loadMain(m.key);const b=document.createElement('button');b.textContent=loaded.has(m.key)?'นำออก':'เพิ่ม';b.onclick=()=>toggleModel(m.key);const x=document.createElement('button');x.textContent=project.isRemoved(m.key)?'กู้คืน':'ลบ';x.onclick=()=>project.isRemoved(m.key)?(project.dropEdit(m.key),renderFiles(),renderOut()):removeEntry(m.key);d.append(a,b,x);mbox.appendChild(d)})}
 const list=$('#list');list.innerHTML='';if(!project.root)return;
 (async()=>{const arc=await project.archiveOf(cur?cur.slice(0,-1):'');if(my!==renderTok)return;const q=$('#q').value.toLowerCase(),crumb=$('#crumb');crumb.innerHTML=`<h3>ไฟล์ทั้งหมด${cur?' › '+esc(cur.slice(0,-1).replace(/>/g,' › ')):''}</h3>`;
  if(cur){const up=document.createElement('button');up.textContent='↰ ชั้นนอก';up.onclick=()=>{const i=cur.slice(0,-1).lastIndexOf('>');cur=i<0?'':cur.slice(0,i+1);renderFiles()};crumb.appendChild(up)}
  arc.files.filter(f=>f.path.toLowerCase().includes(q)).slice(0,300).forEach(f=>{const key=cur+f.path,x=f.name.split('.').pop().toLowerCase(),edited=project.edits.has(key),d=document.createElement('div');d.className='item';
   d.innerHTML=`<div><b>${esc(f.name)}${project.isRemoved(key)?'<span class="tag">ถูกลบ</span>':''}${edited?'<span class="tag">แก้แล้ว</span>':''}</b><small>${esc(f.path)} • ${kb(f.size||f.usize)}</small></div>`;const add=(t,fn)=>{const b=document.createElement('button');b.textContent=t;b.onclick=fn;d.appendChild(b)};
   if(project.isRemoved(key)){add('กู้คืน',()=>{project.dropEdit(key);renderFiles();renderOut()})}else{if(x==='rpf')add('เปิด',()=>{cur=key+'>';renderFiles()});if(x==='yft'||x==='ydr'||x==='ydd'){add('ดู',()=>loadMain(key));add(loaded.has(key)?'นำออก':'เพิ่ม',()=>toggleModel(key))}
   add('บันทึก',()=>guard('กำลังแตกไฟล์…',async()=>saveFile(await project.extract(key),f.name)));add('แทนที่',()=>{replKey=key;$('#replIn').click()});add('ลบ',()=>removeEntry(key))}list.appendChild(d)});
  [...project.edits.keys()].filter(k=>k.startsWith(cur)&&!k.slice(cur.length).includes('>')&&project.isNew(k)&&k.toLowerCase().includes(q)).forEach(k=>{const nm=k.slice(cur.length),d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(nm.split('/').pop())}<span class="tag">ใหม่</span></b><small>${esc(nm)} • ${kb(project.edits.get(k).length)} • ยังไม่บันทึก</small></div>`;
   if(/\.(yft|ydr|ydd)$/i.test(nm)){const b=document.createElement('button');b.textContent='ดู';b.onclick=()=>loadMain(k);d.appendChild(b)}const r=document.createElement('button');r.textContent='ลบ';r.onclick=()=>{project.dropEdit(k);renderFiles();renderOut()};d.appendChild(r);list.appendChild(d)});
  $('#scanLog').textContent=(project.scanLog.length?`ข้ามไฟล์ซ้อน ${project.scanLog.length} ไฟล์ (เปิดไม่ได้):\n`+project.scanLog.map(s=>'• '+s.path+' — '+s.reason).join('\n'):'')+texNote})().catch(e=>fail(e,'ไฟล์'))}
$('#addToRpf').onclick=()=>{if(!project.root)return toast('เปิด RPF ก่อน');$('#addRpfIn').click()};
$('#addRpfIn').onchange=async e=>{const fs=[...e.target.files];e.target.value='';const dir=($('#addPath').value||'').replace(/^\/+|\/+$/g,'');for(const f of fs)project.replace(cur+(dir?dir+'/':'')+f.name,new Uint8Array(await f.arrayBuffer()));toast(`เพิ่ม ${fs.length} ไฟล์เข้า RPF แล้ว — กด “บันทึกเป็น dlc.rpf” ที่แท็บบันทึก`);renderFiles();renderOut()};
$('#q').oninput=renderFiles;let replKey=null;$('#replIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!replKey)return;project.replace(replKey,new Uint8Array(await f.arrayBuffer()));toast('แทนที่ '+replKey.split('>').pop()+' ด้วย '+f.name);renderFiles()};
// add-parts dialog
function renderAdd(){const box=$('#addList'),q=($('#addQ').value||'').toLowerCase();box.innerHTML='';if(!models.length)box.innerHTML='<p class="muted">ยังไม่ได้เปิด RPF — ใช้ปุ่ม “จากไฟล์ในเครื่อง” หรือเปิด dlc.rpf ก่อน</p>';
 models.filter(m=>m.name.toLowerCase().includes(q)).slice(0,120).forEach(m=>{const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${esc(m.name)}${m.hi?'<span class="tag">hi</span>':''}${m.kind!=='yft'?`<span class="tag">${m.kind}</span>`:''}</b><small>${esc(m.where)} • ${kb(m.size)}</small></div>`;const b=document.createElement('button');b.textContent=loaded.has(m.key)?'นำออก':'เพิ่ม';b.onclick=()=>toggleModel(m.key);const x=document.createElement('button');x.textContent=project.isRemoved(m.key)?'กู้คืน':'ลบ';x.onclick=()=>project.isRemoved(m.key)?(project.dropEdit(m.key),renderAdd(),renderFiles(),renderOut()):removeEntry(m.key);d.append(b,x);box.appendChild(d)})}
$('#addBtn').onclick=()=>{renderAdd();$('#addDlg').hidden=false};$('#addQ').oninput=renderAdd;$('#addX').onclick=()=>$('#addDlg').hidden=true;$('#addLocal').onclick=()=>$('#addIn').click();$('#addIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)addLocal(f)};
$('#addAll').onclick=async()=>{for(const m of models)if(!m.hi&&!loaded.has(m.key))await toggleModel(m.key);renderAdd()};
// export
function collectTex(){const by=new Map();for(const root of world.children){const ti=root.userData.texInfo;if(!ti)continue;for(const info of ti.values()){const log=info.log.filter(e=>e.mesh.parent);if(!log.length||!info.src)continue;
  let m=by.get(info.src);if(!m)by.set(info.src,m=new Map());const key=info.name.toLowerCase(),prev=m.get(key);
  m.set(key,(rgba,w,h)=>{prev&&prev(rgba,w,h);const mk=e=>uvMask(w,h,e.mesh.geometry.attributes.uv.array,e.mesh.geometry.index.array,1);for(const e of log)if(e.kind==='fill')fillMasked(rgba,mk(e),e.color);for(const e of log)if(e.kind==='sticker')stamp(rgba,w,h,e.img,e,mk(e))})}}return by}
function renderOut(){if(!project.root){$('#editInfo').textContent='เปิดไฟล์ .rpf ก่อนจึงจะบันทึกเป็น dlc.rpf ได้';return}
 const box=$('#editInfo');box.innerHTML='';const L=[];for(const [k,s] of project.del)if(s.size)L.push(`ลบ ${s.size} ชิ้นใน ${k.split('>').pop()} (รวมไฟล์ _hi คู่กันถ้ามี)`);
 const tx=collectTex();let nt=0;for(const m of tx.values())nt+=m.size;if(nt)L.push(`สี/สติกเกอร์ที่จะเขียนลงพื้นผิวรถ ${nt} แบบ (${[...tx.keys()].map(k=>k.split('>').pop()).join(', ')})`);
 {const pm=[...project.pendingMods.keys()].filter(k=>project.edits.get(k));if(pm.length)L.push('จะลงทะเบียนอะไหล่ใหม่ใน carcols.meta ตอนบันทึก: '+pm.map(k=>k.split(/[>\/]/).pop().replace(/\.yft$/i,'')).join(', '))}
 L.forEach(t=>box.insertAdjacentHTML('beforeend','<div class="item"><div><b>'+esc(t)+'</b></div></div>'));
 const W=[];for(const [k,r] of loaded){if(r===loaded.get(mainKey))continue;if(k.startsWith('local:')){if(!r.userData.packKey)W.push('⚠ '+r.name+' (ไฟล์จากเครื่อง) จะไม่ถูกบันทึกลง dlc.rpf — ทำได้เฉพาะ .yft/.ydr/.ydd และต้องเปิด RPF + เลือกรถหลักก่อน')}else W.push('ℹ '+r.name+' เป็นการพรีวิวเท่านั้น (ไฟล์นี้อยู่ในแพ็กอยู่แล้ว) — เกมจะแสดงเมื่อรถอ้างถึงผ่าน modkit เท่านั้น')}
 if(W.length)W.push('ตำแหน่ง/หมุน/ขนาดของอะไหล่ที่ปรับในแอปยังไม่ถูกเขียนลงไฟล์');
 W.forEach(t=>box.insertAdjacentHTML('beforeend','<div class="item"><div><small>'+esc(t)+'</small></div></div>'));
 for(const [k,v] of project.edits){const d=document.createElement('div');d.className='item';d.innerHTML=`<div><b>${v===null?'ลบออกจากแพ็ก':project.isNew(k)?'เพิ่ม':'แทนที่'} ${esc(k.split('>').pop())}</b><small>${esc(k.replace(/>/g,' › '))}</small></div>`;const b=document.createElement('button');b.textContent='ยกเลิก';b.onclick=()=>{project.dropEdit(k);renderOut();renderFiles();renderAdd()};d.appendChild(b);box.appendChild(d)}
 if(!box.children.length)box.textContent='ยังไม่มีการแก้ไข — จะบันทึกเหมือนไฟล์เดิม'}
$('#saveRpf').onclick=()=>{if(!project.root)return toast('ยังไม่ได้เปิด RPF');guard('กำลังสร้าง dlc.rpf…',async()=>{status('กำลังแก้ไฟล์โมเดลและพื้นผิว แล้วบีบอัด…');await tick();const rep=await project.applyAll(project.del,collectTex(),mainKey);const b=await project.exportBytes();await saveFile(b,'dlc.rpf');
 const notes=[];for(const r of rep.del)notes.push(r.skipped?`${r.key.split('>').pop()} ข้าม (${r.skipped})`:`${r.key.split('>').pop()} ลบ ${r.removed} ชิ้น`);for(const x of rep.mods||[])notes.push(x.skipped?`ข้ามการลงทะเบียน ${x.name}: ${x.skipped}`:x.same?`${x.name} มีใน carcols.meta อยู่แล้ว`:`ลงทะเบียน ${x.name} ใน carcols.meta (แบบ ${x.tmpl} · ${x.type.replace(/^VMT_/,'')})${x.guessed?' — เดาแบบเอง ถ้าผิดเลือกแบบในหน้าเพิ่มอะไหล่':''}`);for(const t of rep.tex)for(const x of t.report)notes.push(x.skipped?`พื้นผิว ${x.name} ข้าม: ${x.skipped}`:`พื้นผิว ${x.name} แก้แล้ว`);
 status(`สร้าง dlc.rpf แล้ว (${kb(b.length)})`+(notes.length?' • '+notes.join(', '):''));if(notes.some(n=>n.includes('ข้าม')))toast('มีบางรายการข้าม ดูแถบสถานะด้านล่าง')})};
$('#saveGlb').onclick=()=>{if(!world.children.length)return toast('ยังไม่มีโมเดล');guard('กำลังส่งออก GLB…',async()=>{const buf=await new Promise((ok,no)=>new GLTFExporter().parse(world,ok,no,{binary:true}));await saveFile(new Uint8Array(buf),'momday-model.glb')})};
const pick=()=>$('#fileIn').click();$('#openBtn').onclick=pick;$('#startBtn').onclick=pick;$('#fileIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openAny(f)};
$('#extraYtdBtn').onclick=()=>$('#extraYtdIn').click();$('#extraYtdIn').onchange=async e=>{const fs=[...e.target.files];e.target.value='';if(!fs.length)return;for(const f of fs)project.addExtraYtd(f.name,new Uint8Array(await f.arrayBuffer()));toast(`โหลดพื้นผิวเสริม ${fs.length} ไฟล์แล้ว`+(mainKey?' — กำลังโหลดโมเดลใหม่':' — เปิดโมเดลเพื่อใช้งาน'));if(mainKey)await loadMain(mainKey)};
$('#keyBtn').onclick=()=>$('#keyIn').click();$('#keyIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const buf=new Uint8Array(await f.arrayBuffer()),t=new TextDecoder().decode(buf).replace(/\s|0x/gi,'');
 AESKEY=/^[0-9a-f]{64}$/i.test(t)?Uint8Array.from(t.match(/../g).map(h=>parseInt(h,16))):buf.length===32?buf:null;if(!AESKEY)throw new Error('AES key ต้องเป็นไฟล์ 32 ไบต์ หรือข้อความ hex 64 ตัว');
 localStorage.setItem('gtav-aes',[...AESKEY].map(b=>b.toString(16).padStart(2,'0')).join(''));toast('บันทึก AES key ในเครื่องนี้แล้ว — เปิด RPF ใหม่อีกครั้ง')}catch(x){fail(x,'AES key')}};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});setTool('select');resize();renderParts();

// ---------- texture painting + stickers (preview here, written into the game's own texture on Save) ----------
let texNote='';const stk={on:false,img:null,entry:null,info:null};
const infoOf=m=>m.userData.texName&&m.parent?rootOf(m).userData.texInfo?.get(m.userData.texName)||null:null;
function maskOf(m,info){const k=info.w+'x'+info.h;if(m.userData.maskKey!==k){m.userData.mask=uvMask(info.w,info.h,m.geometry.attributes.uv.array,m.geometry.index.array,1);m.userData.maskKey=k}return m.userData.mask}
function replay(info){info.rgba.set(info.orig);for(const e of info.log)if(e.mesh.parent&&e.kind==='fill')fillMasked(info.rgba,maskOf(e.mesh,info),e.color);for(const e of info.log)if(e.mesh.parent&&e.kind==='sticker')stamp(info.rgba,info.w,info.h,e.img,e,maskOf(e.mesh,info));info.tex.needsUpdate=true;inv()}
function texPaint(m,color){const info=infoOf(m);if(!info)return false;info.orig??=new Uint8Array(info.rgba);info.log=info.log.filter(e=>!(e.mesh===m&&e.kind==='fill'));info.log.push({mesh:m,kind:'fill',color});replay(info);return true}
async function loadSticker(file){const bm=await createImageBitmap(file),sc=Math.min(1,512/Math.max(bm.width,bm.height)),w=Math.max(1,Math.round(bm.width*sc)),h=Math.max(1,Math.round(bm.height*sc)),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(bm,0,0,w,h);return{w,h,rgba:new Uint8Array(g.getImageData(0,0,w,h).data),name:file.name}}
$('#stAdd').onclick=()=>{if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');$('#stIn').click()};
$('#stIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;await guard('กำลังโหลดรูป…',async()=>{stk.img=await loadSticker(f);stk.entry=null;stk.on=true;hidePop();if(sel)autoPlace(sel);else toast('แตะบนชิ้นส่วนที่ต้องการวางรูป')})};
function maskBBox(mk,w,h){let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mk[y*w+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return x1<0?null:{x0,y0,x1,y1}}
// the picture is put in the middle of the part's own texture area right away (sized to fit); drag / size / rotate with the bar
function autoPlace(m){const info=infoOf(m);if(!info){stk.on=false;return toast('ชิ้นนี้ไม่มีพื้นผิวจากเกม (เป็นสีล้วน) — เพิ่มรูปไม่ได้ ลองชิ้นอื่น')}
 info.orig??=new Uint8Array(info.rgba);const mk=maskOf(m,info),bb=maskBBox(mk,info.w,info.h);if(!bb){stk.on=false;return toast('ไม่พบพื้นที่พื้นผิวของชิ้นนี้')}
 let sx=0,sy=0,n=0;for(let y=bb.y0;y<=bb.y1;y++)for(let x=bb.x0;x<=bb.x1;x++)if(mk[y*info.w+x]){sx+=x+.5;sy+=y+.5;n++}
 const bw=bb.x1-bb.x0+1,bh=bb.y1-bb.y0+1,wpx=Math.min(.7*bw,.7*bh*stk.img.w/stk.img.h),size=Math.min(1,Math.max(.02,wpx/info.w));
 stk.entry={mesh:m,kind:'sticker',img:stk.img,u:sx/n/info.w,v:sy/n/info.h,size,rot:0};info.log.push(stk.entry);stk.info=info;stk.on=true;if(sel!==m)select(m);replay(info);showBar();
 status('วางรูปแล้ว — ลากบนชิ้นส่วนเพื่อเลื่อน ปรับขนาด/หมุนด้วยแถบด้านล่าง เสร็จแล้วกด “เสร็จ” แล้วกด “บันทึกเป็น dlc.rpf”')}
function showBar(){const b=$('#stBar');if(sheetOpen()){b.hidden=true;ptDraw();return}if(!stk.on||!stk.entry){b.hidden=true;return}b.hidden=false;$('#sbSize').value=stk.entry.size;$('#sbRot').value=stk.entry.rot||0;$('#stSize').value=stk.entry.size;$('#stRot').value=stk.entry.rot||0}
const sbSet=(k,id)=>e=>{if(stk.entry){stk.entry[k]=+e.target.value;$(id).value=e.target.value;replay(stk.info)}};$('#sbSize').oninput=sbSet('size','#stSize');$('#sbRot').oninput=sbSet('rot','#stRot');
function stFinish(){stk.on=false;stk.entry=null;$('#stBar').hidden=true}
$('#sbDone').onclick=()=>{stFinish();toast('เสร็จแล้ว — กด “บันทึกเป็น dlc.rpf” เพื่อเขียนรูปลงไฟล์')};
$('#sbDel').onclick=()=>{const info=stk.info;if(!stk.entry||!info){stFinish();return}const i=info.log.lastIndexOf(stk.entry);if(i>=0)info.log.splice(i,1);stFinish();replay(info);toast('เอารูปออกแล้ว')};
function placeSticker(hit){const m=hit.object,info=infoOf(m);if(!info||!hit.uv)return toast('ชิ้นนี้ไม่มีพื้นผิวจากเกม ติดสติกเกอร์ไม่ได้ — ลองชิ้นอื่น');info.orig??=new Uint8Array(info.rgba);
 if(stk.entry&&stk.entry.mesh===m){stk.entry.u=hit.uv.x;stk.entry.v=hit.uv.y}else{stk.entry={mesh:m,kind:'sticker',img:stk.img,u:hit.uv.x,v:hit.uv.y,size:+$('#stSize').value,rot:+$('#stRot').value};info.log.push(stk.entry);stk.info=info}
 if(sel!==m)select(m);replay(info);showBar();status('วางสติกเกอร์แล้ว — ปรับขนาด/หมุนได้ แตะตำแหน่งใหม่หรือลากสติกเกอร์เพื่อย้าย เสร็จแล้วกด “เสร็จสิ้น”')}
const stSet=k=>e=>{if(stk.entry){stk.entry[k]=+e.target.value;replay(stk.info)}};$('#stSize').oninput=stSet('size');$('#stRot').oninput=stSet('rot');
$('#stDone').onclick=()=>{stFinish();toast('เสร็จสิ้น — กด “บันทึกเป็น dlc.rpf” เพื่อเขียนสติกเกอร์ลงไฟล์')};
$('#stUndo').onclick=()=>{const info=sel&&infoOf(sel);if(!info)return toast('แตะเลือกชิ้นส่วนก่อน');for(let i=info.log.length-1;i>=0;i--)if(info.log[i].kind==='sticker'&&info.log[i].mesh===sel){info.log.splice(i,1);break}stk.entry=null;replay(info)};
// ---------- 🧍 riding pose: seat / handlebar grips / foot pegs are bones of the .yft; drag the coloured points or nudge with − / + ; a rider figure shows the result ----------
const POSE={open:false,key:null,sk:null,orig:new Map(),cur:new Map(),sel:null,grp:null,hs:[],lines:null,head:null};let pdrag=null;
const POSE_COL={seat:0xffa000,grip:0x2fd0ff,peg:0x4cd964,other:0xff6bd6};
const poseKind=n=>/^seat|^ik_seat/.test(n)?'seat':/grip|steeringwheel/.test(n)?'grip':/peg/.test(n)?'peg':'other';
const poseBones=()=>POSE.sk?POSE.sk.bones.filter(b=>POSE_BONES.includes(b.name)&&b.leaf):[];
const poseT=b=>POSE.cur.get(b.name)||b.t,posePos=b=>objPos(b,poseT(b));
function poseRoot(){return loaded.get(mainKey)||null}
function poseClear(){if(POSE.grp&&POSE.grp.parent)POSE.grp.parent.remove(POSE.grp);POSE.grp=null;POSE.hs=[];POSE.lines=null;POSE.head=null}
function poseBuild(){poseClear();const root=poseRoot();if(!root)return;const g=new THREE.Group();g.name='pose';g.renderOrder=999;
 for(const b of poseBones()){const m=new THREE.Mesh(new THREE.SphereGeometry(.035,16,12),new THREE.MeshBasicMaterial({color:POSE_COL[poseKind(b.name)],depthTest:false,transparent:true,opacity:.95}));m.userData.bone=b;m.renderOrder=1000;g.add(m);POSE.hs.push(m)}
 const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3*2*16),3));POSE.lines=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({color:0xffe27a,depthTest:false,transparent:true,opacity:.9}));POSE.lines.renderOrder=999;POSE.lines.frustumCulled=false;g.add(POSE.lines);
 POSE.head=new THREE.Mesh(new THREE.SphereGeometry(.1,16,12),new THREE.MeshBasicMaterial({color:0xffe27a,depthTest:false,transparent:true,opacity:.55}));POSE.head.renderOrder=999;g.add(POSE.head);root.add(g);POSE.grp=g;poseRefresh()}
function poseFigure(){const by=n=>{const b=poseBones().find(x=>x.name===n);return b?posePos(b):null},V=a=>new THREE.Vector3(a[0],a[1],a[2]);
 const seat=by('seat_f')||by('seat_dside_f');if(!seat)return null;const gl=by('hbgrip_l')||(by('steeringwheel')&&by('steeringwheel').map((v,i)=>i===0?v-.15:v)),gr=by('hbgrip_r')||(by('steeringwheel')&&by('steeringwheel').map((v,i)=>i===0?v+.15:v));
 const pel=V(seat),sh=pel.clone().add(new THREE.Vector3(0,.10,.52)),sL=sh.clone().add(new THREE.Vector3(-.19,0,0)),sR=sh.clone().add(new THREE.Vector3(.19,0,0)),head=sh.clone().add(new THREE.Vector3(0,.04,.19));
 const pegL=by('footpeg_l')||by('ik_footpeg_l'),pegR=by('footpeg_r')||by('ik_footpeg_r'),hipL=pel.clone().add(new THREE.Vector3(-.09,0,0)),hipR=pel.clone().add(new THREE.Vector3(.09,0,0));
 const fL=pegL?V(pegL):pel.clone().add(new THREE.Vector3(-.17,.28,-.47)),fR=pegR?V(pegR):pel.clone().add(new THREE.Vector3(.17,.28,-.47)),kL=hipL.clone().lerp(fL,.5).add(new THREE.Vector3(0,.13,.06)),kR=hipR.clone().lerp(fR,.5).add(new THREE.Vector3(0,.13,.06));
 const segs=[[pel,sh],[sh,head],[sL,sR],[hipL,hipR]],hand=[[sL,gl],[sR,gr]];let reach=null;
 for(const [s0,g0] of hand){if(!g0)continue;const G=V(g0),e=s0.clone().lerp(G,.5).add(new THREE.Vector3(0,0,-.09));segs.push([s0,e],[e,G]);reach=Math.max(reach||0,s0.distanceTo(G))}
 segs.push([hipL,kL],[kL,fL],[hipR,kR],[kR,fR]);return{segs,head,reach,estFeet:!(pegL&&pegR)}}
function poseRefresh(){if(!POSE.grp)return;for(const m of POSE.hs){const b=m.userData.bone,p=posePos(b);m.position.set(p[0],p[1],p[2]);const on=POSE.sel===b.name;m.scale.setScalar(on?1.5:1);m.material.color.setHex(on?0xff3b30:POSE_COL[poseKind(b.name)])}
 const f=poseFigure(),pos=POSE.lines.geometry.attributes.position;pos.array.fill(0);POSE.head.visible=!!f;if(f){f.segs.slice(0,16).forEach(([a,b],i)=>pos.array.set([a.x,a.y,a.z,b.x,b.y,b.z],i*6));POSE.head.position.copy(f.head)}pos.needsUpdate=true;
 const b=poseBones().find(x=>x.name===POSE.sel),t=b?poseT(b):[0,0,0];for(let k=0;k<3;k++){const el=$('#poseV'+k);if(document.activeElement!==el)el.value=b?(t[k]*100).toFixed(1):''}
 $('#poseHint').textContent=f&&f.reach!=null?`แขน ${(f.reach*100).toFixed(0)} ซม. ${f.reach>.68?'⚠ ยืดเกิน':f.reach<.38?'⚠ งอเกิน':'✓ พอดี'}`:(f?'':'ไม่พบกระดูกที่นั่ง');
 [...$('#poseList').children].forEach(x=>x.classList.toggle('on',x.dataset.n===POSE.sel));inv()}
function poseChips(){const box=$('#poseList');box.textContent='';for(const b of poseBones()){const x=document.createElement('button');x.className='chip';x.dataset.n=b.name;x.textContent=(POSE_LABEL[b.name]||b.name)+(poseBones().filter(o=>POSE_LABEL[o.name]===POSE_LABEL[b.name]).length>1?' ('+b.name+')':'');x.onclick=()=>{POSE.sel=b.name;poseRefresh()};box.append(x)}}
async function poseOpen(){if(!project.root||!mainKey)return toast('เปิดรถจาก dlc.rpf ก่อน (ท่านั่งเก็บอยู่ในไฟล์ .yft ของรถ)');
 if(POSE.key!==mainKey||!POSE.sk){await guard('กำลังอ่านโครงกระดูก…',async()=>{POSE.sk=await readSkeleton(await project.baseBytes(mainKey));POSE.key=mainKey;POSE.orig=new Map();POSE.cur=new Map();for(const b of poseBones())POSE.orig.set(b.name,[...b.t])})}
 if(!POSE.sk)return;const pb=poseBones();if(!pb.length)return toast('ไม่พบกระดูกท่านั่ง (seat_f / hbgrip_l …) ในรถคันนี้');
 for(const [n,t] of POSE.orig)if(!POSE.cur.has(n))POSE.cur.set(n,[...t]);POSE.sel=POSE.sel&&pb.some(b=>b.name===POSE.sel)?POSE.sel:pb[0].name;POSE.open=true;poseChips();poseBuild();$('#poseBar').hidden=false}
function poseClose(){POSE.open=false;$('#poseBar').hidden=true;pdrag=null;poseClear();inv()} // edits stay in POSE.cur: reopen to continue, or apply them first
function poseDispose(){POSE.open=false;POSE.key=null;POSE.sk=null;POSE.orig=new Map();POSE.cur=new Map();$('#poseBar').hidden=true;pdrag=null;POSE.grp=null;POSE.hs=[]}
function poseDown(v,e){if(!POSE.hs.length)return false;ndc(v,e);const hit=ray.intersectObjects(POSE.hs,false)[0];if(!hit)return false;const b=hit.object.userData.bone;POSE.sel=b.name;
 const n=v.cam.getWorldDirection(new THREE.Vector3()),plane=new THREE.Plane().setFromNormalAndCoplanarPoint(n,hit.point);pdrag={v,id:e.pointerId,b,plane};try{v.el.setPointerCapture(e.pointerId)}catch{}v.o.enabled=false;poseRefresh();return true}
function poseMove(v,e){if(!pdrag)return;ndc(v,e);const p=new THREE.Vector3();if(!ray.ray.intersectPlane(pdrag.plane,p))return;const root=poseRoot();if(!root)return;root.worldToLocal(p);
 POSE.cur.set(pdrag.b.name,localOf(pdrag.b,[p.x,p.y,p.z]));poseRefresh()}
for(const el of document.querySelectorAll('#poseBar .pax button'))el.onclick=()=>{const b=poseBones().find(x=>x.name===POSE.sel);if(!b)return;const t=[...poseT(b)],st=+$('#poseStep').value/100;t[+el.dataset.ax]+=st*(+el.dataset.d);POSE.cur.set(b.name,t);poseRefresh()};
for(let k=0;k<3;k++)$('#poseV'+k).onchange=ev=>{const b=poseBones().find(x=>x.name===POSE.sel);if(!b||!Number.isFinite(+ev.target.value))return;const t=[...poseT(b)];t[k]=+ev.target.value/100;POSE.cur.set(b.name,t);poseRefresh()};
$('#poseBtn').onclick=()=>POSE.open?poseClose():poseOpen();$('#poseX').onclick=poseClose;
$('#poseMin').onclick=()=>{const b=$('#poseBar'),m=b.classList.toggle('min');$('#poseMin').textContent=m?'▴':'▾'};
{const bar=$('#poseBar'),hd=$('#poseHandle');let d=null;hd.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=bar.getBoundingClientRect(),pr=bar.offsetParent.getBoundingClientRect();d={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top,pr};try{hd.setPointerCapture(e.pointerId)}catch{}});
 hd.addEventListener('pointermove',e=>{if(!d||e.pointerId!==d.id)return;const x=Math.max(0,Math.min(d.pr.width-60,e.clientX-d.pr.left-d.dx)),y=Math.max(0,Math.min(d.pr.height-34,e.clientY-d.pr.top-d.dy));bar.style.left=x+'px';bar.style.top=y+'px';bar.style.bottom='auto'});
 const end=e=>{if(d&&e.pointerId===d.id)d=null};hd.addEventListener('pointerup',end);hd.addEventListener('pointercancel',end)}
$('#poseReset').onclick=()=>{for(const [n,t] of POSE.orig)POSE.cur.set(n,[...t]);poseRefresh();toast('คืนค่าท่านั่งแล้ว')};
const poseChanged=()=>{const m=new Map();for(const [n,t] of POSE.cur){const o=POSE.orig.get(n);if(o&&t.some((v,k)=>Math.abs(v-o[k])>1e-6))m.set(n,t)}return m};
async function poseApplyAll(){const ch=poseChanged();if(!ch.size){toast('ยังไม่ได้ปรับอะไร');return false}
 return guard('กำลังเขียนท่านั่งลงไฟล์รถ…',async()=>{const base=mainKey.replace(/_hi(\.yft)$/i,'$1'),keys=[...new Set([base,base.replace(/(\.yft)$/i,'_hi$1')])];let n=0;
  for(const k of keys){let bytes;try{bytes=await project.baseBytes(k)}catch{continue}if(!bytes)continue;const out=await applyPoseByName(bytes,ch);if(out!==bytes){project.replace(k,out);n++}}
  for(const [nm,t] of ch)POSE.orig.set(nm,[...t]);POSE.sk=await readSkeleton(await project.baseBytes(mainKey));POSE.cur=new Map([...POSE.orig].map(([k,v])=>[k,[...v]]));renderOut();poseRefresh();toast(`เขียนท่านั่งลง ${n} ไฟล์ของรถแล้ว — กด 💾 บันทึก เพื่อสร้าง dlc.rpf`);return true})}
$('#poseApply').onclick=poseApplyAll;$('#poseSave').onclick=async()=>{if(poseChanged().size&&!(await poseApplyAll()))return;ptab('out');$('#saveRpf').click()};
// ---------- tap a part → 🎨 พื้นผิว: its own texture, edited right here (drag / size / rotate / stretch / fill the part's area) ----------
let ptMap=null,ptDrag=false,ptRaf=0;
const sheetOpen=()=>!$('#ptDlg').hidden,ptEntry=()=>stk.on&&stk.entry&&stk.entry.mesh===sel&&stk.info?stk.entry:null;
function ptDraw(){const m=sel,info=m&&infoOf(m),cv=$('#ptCv'),g=cv.getContext('2d');g.clearRect(0,0,cv.width,cv.height);ptMap=null;
 const dis=!info;['ptAdd','ptEdit','ptDel','ptRst','ptPng'].forEach(i=>$('#'+i).disabled=dis);$('#ptTitle').textContent='พื้นผิว: '+(m?nameOf(m):'-');const e=ptEntry();$('#ptCtl').hidden=!e;
 if(!info){$('#ptInfo').textContent='ชิ้นนี้ไม่มีพื้นผิวจากเกม (เป็นสีล้วน) — ใช้สีในแท็บ สี/ลาย แทน';return}
 const mk=maskOf(m,info),bb=maskBBox(mk,info.w,info.h)||{x0:0,y0:0,x1:info.w-1,y1:info.h-1},bw=bb.x1-bb.x0+1,bh=bb.y1-bb.y0+1,ex=Math.round(.3*Math.max(bw,bh));
 const rx0=Math.max(0,bb.x0-ex),ry0=Math.max(0,bb.y0-ex),rx1=Math.min(info.w-1,bb.x1+ex),ry1=Math.min(info.h-1,bb.y1+ex),rw=rx1-rx0+1,rh=ry1-ry0+1,id=new ImageData(rw,rh); // a little margin around the part so a picture can be moved around
 for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const a=4*((ry0+y)*info.w+rx0+x),b2=4*(y*rw+x);id.data[b2]=info.rgba[a];id.data[b2+1]=info.rgba[a+1];id.data[b2+2]=info.rgba[a+2];id.data[b2+3]=mk[(ry0+y)*info.w+rx0+x]?255:80}
 const t=document.createElement('canvas');t.width=rw;t.height=rh;t.getContext('2d').putImageData(id,0,0);const sc=Math.min(cv.width/rw,cv.height/rh),dw=rw*sc,dh=rh*sc,ox=(cv.width-dw)/2,oy=(cv.height-dh)/2;g.imageSmoothingEnabled=true;g.drawImage(t,ox,oy,dw,dh);ptMap={rx0,ry0,sc,ox,oy};
 g.strokeStyle='#ffffff88';g.setLineDash([4,4]);g.lineWidth=1;g.strokeRect(ox+(bb.x0-rx0)*sc,oy+(bb.y0-ry0)*sc,bw*sc,bh*sc);g.setLineDash([]); // dashed box = the part's own area
 if(e){const w=info.w,h=info.h,tw=e.size*w*(e.sx||1),th=e.size*w*e.img.h/e.img.w*(e.sy||1),rad=(e.rot||0)*Math.PI/180,c=Math.cos(rad),sn=Math.sin(rad),cx=e.u*w,cy=e.v*h;
  const P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b2])=>{const dx=a*tw/2,dy=b2*th/2;return[ox+(cx+dx*c-dy*sn-rx0)*sc,oy+(cy+dx*sn+dy*c-ry0)*sc]});
  g.strokeStyle='#4da3ff';g.lineWidth=2;g.beginPath();P.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.stroke();g.fillStyle='#4da3ff';g.beginPath();g.arc(ox+(cx-rx0)*sc,oy+(cy-ry0)*sc,4,0,7);g.fill();
  const set=(id2,v)=>{const el=$(id2);if(document.activeElement!==el)el.value=v};set('#ptSize',e.size);set('#ptRot',e.rot||0);set('#ptSx',e.sx||1);set('#ptSy',e.sy||1)}
 const n=info.log.filter(x=>x.mesh===m).length,src=info.src&&!String(info.src).startsWith('extra:')?(info.src==='yft:embedded'?'ฝังในไฟล์ .yft':String(info.src).split('>').pop()):null;
 $('#ptInfo').textContent=`พื้นผิว “${info.name}” ${info.w}×${info.h}\nมาจาก: ${src||'ไฟล์ที่เปิดจากเครื่อง'}\nแก้ไขบนชิ้นนี้: ${n} รายการ`+(src?'':'\n⚠ บันทึกลง dlc.rpf ไม่ได้ — ต้องเปิดผ่าน dlc.rpf')}
function openPartTex(){if(!sel)return toast('แตะเลือกชิ้นส่วนก่อน');hidePop();ptDraw();$('#ptDlg').hidden=false}
function ptClose(){$('#ptDlg').hidden=true;stFinish()}
$('#popTex').onclick=openPartTex;$('#ptX').onclick=ptClose;
$('#ptAdd').onclick=()=>$('#stIn').click(); // the sheet stays open: the picture appears in the preview, ready to adjust
$('#ptEdit').onclick=()=>{const info=sel&&infoOf(sel);if(!info)return;let e=null;for(let i=info.log.length-1;i>=0;i--)if(info.log[i].kind==='sticker'&&info.log[i].mesh===sel){e=info.log[i];break}
 if(!e)return toast('ยังไม่มีรูปที่เพิ่มบนชิ้นนี้ — กด ➕ เพิ่มรูป');stk.entry=e;stk.info=info;stk.img=e.img;stk.on=true;ptDraw()};
function ptFit(mode){const e=ptEntry(),info=stk.info;if(!e)return;const mk=maskOf(e.mesh,info),bb=maskBBox(mk,info.w,info.h)||{x0:0,y0:0,x1:info.w-1,y1:info.h-1},bw=bb.x1-bb.x0+1,bh=bb.y1-bb.y0+1,ar=e.img.w/e.img.h;
 e.rot=0;e.sx=1;e.sy=1;e.u=(bb.x0+bw/2)/info.w;e.v=(bb.y0+bh/2)/info.h;
 if(mode==='fill'){e.size=Math.min(3,bw/info.w);e.sy=bh*ar/bw} // stretched to the part's whole area
 else{const wpx=mode==='cover'?Math.max(bw,bh*ar):Math.min(bw,bh*ar);e.size=Math.min(3,wpx/info.w)} // cover = no gaps, keeps the shape (edges cut) • contain = whole picture inside
 replay(info);ptDraw()}
$('#ptFill').onclick=()=>ptFit('fill');$('#ptCover').onclick=()=>ptFit('cover');$('#ptContain').onclick=()=>ptFit('contain');
for(const [k,id2] of [['size','#ptSize'],['rot','#ptRot'],['sx','#ptSx'],['sy','#ptSy']])$(id2).oninput=ev=>{const e=ptEntry();if(!e)return;e[k]=+ev.target.value;replay(stk.info);ptDraw()};
$('#ptRm').onclick=()=>{const info=stk.info,e=ptEntry();if(!e)return;const i=info.log.lastIndexOf(e);if(i>=0)info.log.splice(i,1);stFinish();replay(info);ptDraw();toast('เอารูปออกแล้ว')};
$('#ptOk').onclick=()=>{stFinish();ptDraw();toast('เสร็จแล้ว — กด 💾 บันทึกลง dlc.rpf เพื่อเขียนลงไฟล์')};
{const cv=$('#ptCv'),mv=ev=>{const e=ptEntry(),info=stk.info;if(!e||!ptMap)return;const r=cv.getBoundingClientRect(),px=(ev.clientX-r.left)*cv.width/r.width,py=(ev.clientY-r.top)*cv.height/r.height;
  e.u=Math.min(1,Math.max(0,(ptMap.rx0+(px-ptMap.ox)/ptMap.sc)/info.w));e.v=Math.min(1,Math.max(0,(ptMap.ry0+(py-ptMap.oy)/ptMap.sc)/info.h));if(!ptRaf)ptRaf=requestAnimationFrame(()=>{ptRaf=0;replay(info);ptDraw()})};
 cv.addEventListener('pointerdown',ev=>{if(!ptEntry())return;ptDrag=true;try{cv.setPointerCapture(ev.pointerId)}catch{}mv(ev)});cv.addEventListener('pointermove',ev=>{if(ptDrag)mv(ev)});for(const t of ['pointerup','pointercancel'])cv.addEventListener(t,()=>{ptDrag=false})}
$('#ptDel').onclick=()=>{const info=sel&&infoOf(sel);if(!info)return;info.orig??=new Uint8Array(info.rgba);info.log=info.log.filter(e=>e.mesh!==sel);texPaint(sel,$('#ptCol').value);stFinish();ptDraw();toast('ลบแล้ว (ทาสีทับพื้นที่ของชิ้นนี้) — กด 💾 บันทึกลง dlc.rpf')};
$('#ptRst').onclick=()=>{const info=sel&&infoOf(sel);if(!info)return;info.log=info.log.filter(e=>e.mesh!==sel);if(info.orig)replay(info);stFinish();ptDraw();toast('คืนพื้นผิวเดิมของชิ้นนี้แล้ว')};
$('#ptPng').onclick=()=>guard('กำลังสร้างรูป…',async()=>{const info=sel&&infoOf(sel);if(!info)return;const c=document.createElement('canvas');c.width=info.w;c.height=info.h;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(info.rgba),info.w,info.h),0,0);
 const blob=await new Promise(r=>c.toBlob(r,'image/png'));await saveFile(new Uint8Array(await blob.arrayBuffer()),safe(info.name||'texture')+'.png')});
$('#ptSave').onclick=()=>{ptClose();if(!project.root){toast('เปิด dlc.rpf ก่อนจึงจะบันทึกได้');return}ptab('out');$('#saveRpf').click()};
// ---------- delete from pack / load file into pack / credits ----------
function removeEntry(key){project.remove(key);const r=loaded.get(key);if(r)removeRoot(r);renderFiles();renderAdd();renderOut();toast('ลบ '+key.split('>').pop()+' ออกจากแพ็กแล้ว — มีผลเมื่อกดบันทึก (ยกเลิกได้ที่แท็บบันทึก)')}
function fillTargets(){const s=$('#addTarget'),prev=s.value,had=s.options.length>0,opts=new Map([[cur,'โฟลเดอร์ที่เปิดอยู่ในแท็บไฟล์ ('+(cur?cur.slice(0,-1).replace(/>/g,' › '):'ราก')+')']]);for(const m of models){const v=m.where==='(ราก)'?'':m.where.replace(/ › /g,'>')+'>';if(!opts.has(v))opts.set(v,v?v.slice(0,-1).replace(/>/g,' › '):'ราก dlc.rpf')}
 s.innerHTML='';for(const [v,t] of opts){const o=document.createElement('option');o.value=v;o.textContent=t;s.appendChild(o)}if(had&&opts.has(prev))s.value=prev}
let loadTgt='';$('#addLoad').onclick=()=>{if(!project.root)return toast('เปิด RPF ก่อน');loadTgt=$('#addTarget').value||'';$('#addLoadIn').click()};
$('#addLoadIn').onchange=async e=>{const fs=[...e.target.files];e.target.value='';const tgt=loadTgt;let nreg=0;for(const f of fs){const key=tgt+f.name;project.replace(key,new Uint8Array(await f.arrayBuffer()));if(queueReg(key))nreg++;const x=f.name.split('.').pop().toLowerCase();
  if(['yft','ydr','ydd'].includes(x)&&!models.some(m=>m.key===key))models.push({key,name:f.name,kind:x,where:tgt?tgt.slice(0,-1).replace(/>/g,' › '):'(ราก)',size:f.size,hi:/_hi\./i.test(f.name)});}
 renderAdd();renderFiles();renderOut();toast(`โหลด ${fs.length} ไฟล์เข้าแพ็กแล้ว`+(nreg?` • จะลงทะเบียน ${nreg} อะไหล่ใหม่ใน carcols.meta ให้ตอนบันทึก`:'')+' — กด “เพิ่ม” เพื่อดูในฉาก และ “บันทึกเป็น dlc.rpf” เพื่อเขียนลงไฟล์')};
$('#addTarget').onchange=()=>{tgtTouched=true};
$('#addBtn').addEventListener('click',async()=>{tgtTouched=false;fillTargets();const info=await detectMods();if(!info)return;
 const s=$('#addTarget');if(!tgtTouched&&info.dir!==null&&[...s.options].some(o=>o.value===info.dir))s.value=info.dir;
 const t=$('#addTmpl'),keep=t.value;t.innerHTML='<option value="">อัตโนมัติ (เดาจากชื่อไฟล์)</option>';for(const m of info.mods){const o=document.createElement('option');o.value=m.modelName;o.textContent=m.modelName+' ('+m.type.replace(/^VMT_/,'')+')';t.appendChild(o)}
 t.value=[...t.options].some(o=>o.value===keep)?keep:'';$('#addKitInfo').textContent='modkit ของรถ: '+info.kit+(info.dir!==null?' • แพ็กอะไหล่: '+(info.dir?info.dir.replace(/>$/,'').replace(/>/g,' › '):'ราก'):'')});$('#aboutBtn').onclick=()=>$('#aboutDlg').hidden=false;$('#aboutX').onclick=()=>$('#aboutDlg').hidden=true;

console.info('%cMomday','font-weight:bold;color:#3b82f6','© 2026 Momday — developed with Claude (Anthropic). All rights reserved.');

$('#panelBtn').onclick=()=>{document.body.classList.toggle('nopanel');inv()};
// ---------- แปลงมอด GTA SA: ใส่ .dff + .txd แล้วดูโมเดล (ขั้นที่ 1) ----------
const SA={dff:null,txd:null,dffName:'',txdName:'',images:[]};
const saInfo=m=>$('#saInfo').textContent=m;
// texture names the .dff asks for, and which of them the .txd / the added pictures cover — a picture can be tied to any name (its file name no longer has to match)
const saNameKey=x=>String(x).toLowerCase();
const saTexNames=dff=>{const set=new Set();for(const g of dff.geometries)for(const m of g.materials||[])if(m.texture)set.add(m.texture);return[...set]};
function saNames(){if(SA.names===undefined){try{SA.names=saTexNames(parseDff(SA.dff))}catch{SA.names=[]}}return SA.names||[]}
function saTxdNames(){if(SA.txd&&SA.txdNames===undefined){try{SA.txdNames=new Set(parseTxd(SA.txd).map(t=>saNameKey(t.name)))}catch{SA.txdNames=new Set()}}return SA.txdNames||new Set()}
const saAuto=()=>autoMatchImages(saNames(),SA.images,saTxdNames()); // pictures are matched to the names the .dff asks for automatically
function saNeedRender(){const box=$('#saNeed');if(!box)return;box.textContent='';if(!SA.dff||!SA.images.length&&!SA.txd)return;
 const r=saAuto(),names=saNames(),have=saTxdNames(),line=(t,c)=>{const d=document.createElement('div');d.className=c||'muted';d.textContent=t;box.append(d);return d};
 if(r.matched.length)line('✓ จับคู่รูปกับพื้นผิวอัตโนมัติ '+r.matched.length+' อัน: '+r.matched.slice(0,8).map(m=>m.tex+' ← '+m.image).join(', ')+(r.matched.length>8?'…':''));
 const need=r.unmatchedTex;if(!need.length){if(SA.images.length&&names.length)line('✓ ทุกพื้นผิวที่ .dff ต้องการมีรูปหรืออยู่ใน .txd แล้ว');return}
 line((r.matched.length||SA.images.length?'ยังไม่มีรูปสำหรับ ':'พื้นผิวที่ .dff ต้องการแต่ไม่มีรูป/.txd: ')+need.length+' ชื่อ (วัสดุเหล่านี้จะเป็นสีทึบ) — ถ้ารูปชื่อไม่ตรง เลือกจับคู่เองได้:');
 const spare=SA.images.filter(i=>r.unmatchedImg.includes(i.name)),setImg=(n,im)=>{SA.images=SA.images.filter(x=>saNameKey(x.name)!==saNameKey(n));SA.images.push({...im,name:n});saRefresh();toast('ใช้รูปเป็นพื้นผิว “'+n+'” แล้ว')};
 for(const n of need.slice(0,60)){const row=document.createElement('div');row.className='nrow';const b=document.createElement('b');b.textContent='✗ '+n;row.append(b);
  if(spare.length){const sel=document.createElement('select');sel.innerHTML='<option value="">เลือกจากรูปที่เพิ่มไว้…</option>';spare.forEach((im,i)=>{const o=document.createElement('option');o.value=i;o.textContent=im.name+' ('+im.w+'×'+im.h+')';sel.append(o)});sel.onchange=()=>{if(sel.value!=='')setImg(n,spare[+sel.value])};row.append(sel)}
  const pick=document.createElement('button');pick.textContent='➕ รูปจากเครื่อง';pick.onclick=async()=>{const im=await pickImage();if(im)setImg(n,im)};row.append(pick);box.append(row)}
 if(need.length>60)line('… และอีก '+(need.length-60)+' ชื่อ')}
function saRefresh(){saInfo((SA.dff?'✓ DFF: '+SA.dffName+' ('+(SA.dff.length/1048576).toFixed(1)+' MB)':'ยังไม่ได้เลือก .dff')+'\n'+(SA.txd?'✓ TXD: '+SA.txdName+' ('+(SA.txd.length/1048576).toFixed(1)+' MB)':SA.images.length?'ไม่ได้เลือก .txd — ใช้รูปที่เพิ่มแทน':'ยังไม่ได้เลือก .txd (ไม่บังคับ — หรือเพิ่มรูปเป็นพื้นผิวได้)')+(SA.images.length?'\n✓ รูปพื้นผิว '+SA.images.length+' รูป: '+SA.images.slice(0,8).map(i=>i.name).join(', ')+(SA.images.length>8?'…':''):''));$('#saView').disabled=!SA.dff;$('#saTex').disabled=!SA.txd;saPrepConvert();saNeedRender()}
$('#saBtn').onclick=()=>{saRefresh();$('#saDlg').hidden=false};$('#saX').onclick=()=>$('#saDlg').hidden=true;
$('#saPickDff').onclick=()=>$('#saDffIn').click();$('#saPickTxd').onclick=()=>$('#saTxdIn').click();
$('#saDffIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;SA.dff=new Uint8Array(await f.arrayBuffer());SA.dffName=f.name;SA.names=undefined;saRefresh()};
async function imgRgba(file,maxDim=4096){const bm=await createImageBitmap(file),k=Math.min(1,maxDim/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bm.width*k));c.height=Math.max(1,Math.round(bm.height*k));const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bm,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height);return{w:c.width,h:c.height,rgba:new Uint8Array(d.data.buffer.slice(0))}}
function pickImage(){return new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const f=i.files[0];if(!f)return res(null);try{res(await imgRgba(f))}catch{toast('อ่านรูปไม่ได้');res(null)}};i.oncancel=()=>res(null);i.click()})}
initTexUI({project,$,toast,guard,saveFile,pickImage});
$('#saPickImg').onclick=()=>$('#saImgIn').click();$('#saClrImg').onclick=()=>{SA.images=[];saRefresh()};
$('#saImgIn').onchange=e=>{const fs=[...e.target.files];e.target.value='';if(!fs.length)return;guard('กำลังอ่านรูป…',async()=>{let bad=0;for(const f of fs){try{const im=await imgRgba(f,2048),nm=f.name.replace(/\.[^.]+$/,'').replace(/[^\x21-\x7E]/g,'_').slice(0,31)||'tex'+SA.images.length;SA.images=SA.images.filter(x=>x.name.toLowerCase()!==nm.toLowerCase());SA.images.push({name:nm,...im})}catch{bad++}}saRefresh();toast(bad?'อ่านรูปไม่ได้ '+bad+' ไฟล์':'เพิ่มรูปแล้ว '+SA.images.length+' รูป — ชื่อไฟล์ต้องตรงกับชื่อพื้นผิวใน .dff')})};
$('#saTxdIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;SA.txd=new Uint8Array(await f.arrayBuffer());SA.txdName=f.name;SA.txdNames=undefined;saRefresh()};
$('#saView').onclick=async()=>{if(!SA.dff)return;$('#saDlg').hidden=true;await guard('กำลังอ่านโมเดล GTA SA…',async()=>{const {root,stats}=buildSa(SA.dff,SA.txd,SA.dffName,saAuto().images);clearWorld();attach(root,'local:sa:'+SA.dffName);$('#title').textContent=SA.dffName;setTool('select');frameAll();ptab('scene');
 const miss=stats.missing.length?` • พื้นผิวที่ไม่พบใน TXD: ${stats.missing.length} (${stats.missing.slice(0,6).join(', ')}${stats.missing.length>6?'…':''})`:'';
 status(`SA: ${stats.parts} ชิ้น • ${stats.verts.toLocaleString()} จุดยอด • ${Math.round(stats.tris).toLocaleString()} สามเหลี่ยม • พื้นผิว ${stats.textures}/${stats.used.length}`+miss);
 if(stats.missing.length)$('#errlog').textContent='พื้นผิวที่วัสดุอ้างถึงแต่ไม่อยู่ในไฟล์ .txd นี้ (อาจอยู่ใน .txd อื่นของมอด):\n'+stats.missing.join(', ')})};
// ขั้นที่ 2: แปลงพื้นผิว SA (.txd) -> GTA V (.ytd)
let saYtd=null;const saBase=()=>((SA.txdName||SA.dffName||'sa').replace(/\.\w+$/,'').replace(/[^A-Za-z0-9_-]+/g,'_'))||'sa';
$('#saTex').onclick=()=>guard('กำลังแปลงพื้นผิว…',async()=>{const txd=parseTxd(SA.txd),r=await buildYtd(txdToYtdTextures(txd));saYtd=r.bytes;const nm=($('#saYtdName').value||'').trim()||saBase()+'.ytd';$('#saYtdName').value=nm;$('#saYtdName').hidden=false;$('#saTexRow').hidden=false;
 $('#saTexInfo').textContent=`แปลงแล้ว ${r.stats.count} พื้นผิว • ไฟล์ ${kb(r.bytes.length)} (ก่อนบีบ ${kb(r.stats.systemSize+r.stats.graphicsSize)})`+(r.stats.tooBigForRpf?'\n⚠ ใหญ่เกิน 16 MB ใส่ลงใน RPF ไม่ได้ (บันทึกเป็นไฟล์ได้)':'');status('แปลงพื้นผิว SA → .ytd เสร็จ: '+r.stats.count+' พื้นผิว')});
const saYtdName=()=>(($('#saYtdName').value||'').trim()||saBase()+'.ytd').replace(/(\.ytd)?$/i,'.ytd');
$('#saTexSave').onclick=async()=>{if(!saYtd)return;await saveFile(saYtd,saYtdName());status('บันทึก '+saYtdName()+' แล้ว')};
$('#saTexRpf').onclick=()=>{if(!saYtd)return;if(!project.root)return toast('เปิด dlc.rpf ก่อน (ปุ่ม 📂 เปิด) จึงจะเพิ่มเข้า RPF ได้');
 const base=project.ytds.find(k=>!k.startsWith('extra:')),dir=base&&base.includes('>')?base.slice(0,base.lastIndexOf('>')+1):(typeof cur==='string'?cur:''),key=dir+saYtdName();
 project.replace(key,saYtd);$('#saDlg').hidden=true;if(typeof renderFiles==='function')renderFiles();if(typeof renderOut==='function')renderOut();toast('เพิ่ม '+saYtdName()+' เข้า RPF แล้ว ('+(dir?dir.slice(0,-1).replace(/>/g,' › '):'ราก')+') — กดบันทึกเป็น dlc.rpf ที่แท็บบันทึก')};
// ขั้นที่ 3: แปลงเป็นมอดแอดออน GTA V (dlc.rpf) โดยใช้รถฐานจากแพ็กที่เปิดอยู่
let saPack=null;
const donorCache=new Map();
async function loadDonor(rec){let d=donorCache.get(rec.id);if(d)return d;let buf;if(rec.url){const r=await fetch(rec.url);if(!r.ok)throw new Error('โหลดรถฐานในแอพไม่ได้ ('+rec.url+')');buf=await r.arrayBuffer()}else buf=rec.data;const b=new Blob([buf]);b.name='dlc.rpf';const p=new Project();await p.open(b);d={p,key:rec.key,name:rec.name,kind:rec.kind};donorCache.set(rec.id,d);return d}
async function pickDonor(all,kind,groups){const c=all.filter(d=>kind==='unknown'||d.kind===kind);if(!c.length)return null;if(c.length===1)return c[0];let best=c[0],bs=1e9;
 for(const rec of c){try{const d=await loadDonor(rec),pr=await probeBase(await d.p.baseBytes(d.key)),f=alignGroups(groups,pr.bones).fit,s=f?Math.abs(Math.log(f.scale))+Math.abs(f.pitchDeg)/45:0.8;if(s<bs){bs=s;best=rec}}catch{}}return best} // the donor whose wheelbase needs the least scaling
async function saPrepConvert(){const sel=$('#saBaseSel'),keep=sel.value,list=(project.root&&typeof models!=='undefined'?models:[]).filter(m=>m.kind==='yft'&&!m.hi);sel.innerHTML='';
 const add=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;sel.appendChild(o)};
 add('auto','อัตโนมัติ — เลือกรถฐานตามชนิดรถ (มอเตอร์ไซค์ / รถยนต์)');
 try{for(const d of await allDonors())add(d.id,'รถฐาน: '+d.name)}catch{}
 for(const m of list)add(m.key,'ใช้ไฟล์ที่เปิดอยู่: '+m.name+' — '+m.where);
 if([...sel.options].some(o=>o.value===keep))sel.value=keep;sel.disabled=false;if(!$('#saName').value&&SA.dffName)$('#saName').value=safeModelName(SA.dffName.replace(/_\d+(?=\.)/,''));$('#saConvert').disabled=!SA.dff}
$('#saAddDonor').onclick=()=>$('#saDonorIn').click();
$('#saDonorIn').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;guard('กำลังตรวจรถฐาน…',async()=>{const buf=await f.arrayBuffer(),b=new Blob([buf]);b.name=f.name;const p=new Project();await p.open(b);const key=await findMainYft(p);if(!key)throw new Error('ไม่พบไฟล์ .yft ของรถใน RPF นี้');const pr=await probeBase(await p.baseBytes(key));
 const th={car:'รถยนต์',bike:'มอเตอร์ไซค์',unknown:'ไม่ทราบชนิด'},rec={id:'user:'+Date.now(),name:key.split('>').pop().replace(/\.yft$/i,'')+' ('+th[pr.kind]+')',kind:pr.kind,key,data:buf};
 await saveUserDonor(rec);donorCache.set(rec.id,{p,key,name:rec.name,kind:rec.kind});await saPrepConvert();$('#saBaseSel').value=rec.id;toast('เพิ่มรถฐานแล้ว: '+rec.name+' — แอพจำไว้ให้แล้ว')})};
$('#saConvert').onclick=()=>guard('กำลังแปลงเป็นมอด GTA V…',async()=>{const sel=$('#saBaseSel').value;if(!sel||!SA.dff)return toast('เลือกไฟล์ .dff ก่อน');
 const name=safeModelName($('#saName').value||SA.dffName),prog=m=>{$('#busyTxt').textContent=m},step=async m=>{prog(m);await tick()};
 await step('อ่านโมเดล SA…');let txd=[];if(SA.txd){try{txd=parseTxd(SA.txd)}catch(e){throw new Error('อ่าน .txd ไม่ได้: '+e.message+' — ลองแปลงไฟล์ .txd ด้วยโปรแกรมแปลง (TXD Workshop) หรือใส่เป็นรูปด้วยปุ่ม “เพิ่มรูปเป็นพื้นผิว” แทน')}}
 const dffP=parseDff(SA.dff),haveT=new Set(txd.map(t=>t.name.toLowerCase())),auto=autoMatchImages(saTexNames(dffP),SA.images,haveT);txd=mergeTxd(txd,auto.images); // pictures act as the .txd: same path, so the colours come through exactly as with a real .txd
 const prep=prepareSa(dffP,txd);let groups=prep.groups;const notes=prep.notes;if(!groups.length)throw new Error('ไม่พบเรขาคณิตในไฟล์ .dff');
 const kind=vehicleKind(groups);let P=project,base=sel,dnote='';
 if(sel==='auto'||/^(builtin|user):/.test(sel)){const all=await allDonors();const rec=sel==='auto'?await pickDonor(all,kind,groups):all.find(d=>d.id===sel);
  if(!rec)throw new Error(kind==='car'?'ยังไม่มีรถฐานแบบรถยนต์ — กด “เพิ่มรถฐานของฉัน” แล้วเลือก dlc.rpf ของรถยนต์ GTA V ที่เล่นได้ในรันเนอร์ (ทำครั้งเดียว แอพจำไว้ให้)':'ไม่พบรถฐาน — กด “เพิ่มรถฐานของฉัน”');
  await step('กำลังโหลดรถฐาน “'+rec.name+'”…');const d=await loadDonor(rec);P=d.p;base=d.key;if(rec.kind!=='unknown'&&kind!=='unknown'&&rec.kind!==kind)dnote='⚠ ชนิดรถไม่ตรงกับรถฐาน (รถ SA: '+kind+', รถฐาน: '+rec.kind+') ล้อ/ประตูอาจไม่ขยับ'}
 let donorYtd=null;try{donorYtd=await P.baseBytes(base.replace(/\.yft$/i,'.ytd'))}catch{}
 let tnote='';if(donorYtd){const slots=await ytdSlotCount(donorYtd),r=limitTextures(groups,slots,txd);if(r.changed){groups=r.groups;tnote='พื้นผิวมากกว่าช่องของรถฐาน ('+slots+') — รวมสีที่ใกล้กัน/ลดพื้นผิวที่ใช้น้อยเป็นสีทึบ'}}
 await step('แปลงโมเดลหลัก…');const lo=await convertToYft(await P.baseBytes(base),groups,{onProgress:prog});
 const i=base.lastIndexOf('>'),hiKey=base.slice(0,i+1)+base.slice(i+1).replace(/\.yft$/i,'_hi.yft');let hiBase=null;try{hiBase=await P.baseBytes(hiKey)}catch{}
 let hi=null;if(hiBase){await step('แปลงโมเดล _hi…');hi=(await convertToYft(hiBase,groups,{onProgress:prog})).bytes}
 await step('สร้างพื้นผิว .ytd…');const ytd=await buildSaYtd(txd,lo.texNames,donorYtd,[]);
 await step('ประกอบ dlc.rpf…');const pack=await buildAddonPack(P,{baseKey:base,newName:name,yft:lo.bytes,hi,ytd:ytd.bytes,displayName:$('#saName').value.trim()||SA.dffName.replace(/\.[^.]+$/,'')});saPack=pack.bytes;
 const S=lo.stats,L=[`✓ สร้างแพ็กสำเร็จ ${kb(pack.bytes.length)} — รถ “${pack.info.newName}” (ฐาน: ${pack.info.baseName})`,
  `โมเดล: ${S.originalVertices.toLocaleString()} → ${S.vertices.toLocaleString()} จุดยอด${S.weldResolution?' (รวมจุดที่ใกล้กันเพื่อให้พอดีขนาดไฟล์)':''} • ${S.used} ชิ้น • พื้นผิว ${ytd.stats.count}${hi?' • มีไฟล์ _hi':''}`];
 if(notes.skippedAtomics||notes.duplicates)L.push(`ตัดชิ้นที่ไม่จำเป็นออกอัตโนมัติ: LOD/ชิ้นพัง/ชิ้นเสริม ${notes.skippedAtomics} • ชิ้นซ้ำ ${notes.duplicates}${notes.skippedNames.length?' ('+notes.skippedNames.join(', ')+')':''}`);if(tnote)L.push(tnote);L.push(`ชื่อในเกม: “${pack.info.gxt2?($('#saName').value.trim()||pack.info.newName):'—'}”`);
 if(auto.matched.length)L.push(`รูป → พื้นผิว จับคู่อัตโนมัติ ${auto.matched.length} อัน (${auto.matched.slice(0,5).map(m=>m.tex+' ← '+m.image).join(', ')}${auto.matched.length>5?'…':''})`);
 if(SA.images.length&&auto.unmatchedImg.length)L.push(`รูปที่ไม่ตรงกับพื้นผิวใดเลย ${auto.unmatchedImg.length} รูป (ไม่ได้ใช้): ${auto.unmatchedImg.slice(0,6).join(', ')}${auto.unmatchedImg.length>6?'…':''} — จับคู่เองได้ในหน้าแปลง`);
 if(notes.missing.size)L.push('พื้นผิวที่ไม่พบใน TXD/รูป (ใช้สีทึบแทน): '+[...notes.missing].slice(0,8).join(', ')+(notes.missing.size>8?'…':''));
 {const sz=(ytd.stats.sizes||[]).filter(x=>!/^mc_/i.test(x.name)),shr=sz.filter(x=>(x.w<x.srcW||x.h<x.srcH)),bg=sz.filter(x=>x.format==='bgra'&&x.w>8);
  if(sz.length)L.push(`ความละเอียดพื้นผิวในเกม: ${sz.length-shr.length}/${sz.length} อันเต็มขนาดต้นฉบับ${bg.length?` • ${bg.length} อันเก็บแบบไม่บีบ (คมสุด)`:''}${shr.length?` • ${shr.length} อันถูกย่อเพราะช่องของรถฐานเล็ก (${shr.slice(0,4).map(x=>x.name+' '+x.srcW+'×'+x.srcH+'→'+x.w+'×'+x.h).join(', ')}) — ลองเลือกรถฐานอื่นที่มีช่องพื้นผิวใหญ่กว่า`:''}`)}
 if(S.uvGrid&&S.uvGrid<128)L.push(`⚠ โมเดลมีจุดยอดมากเกินไป ต้องรวมจุดอย่างหนัก — พิกัดพื้นผิวถูกปัดเป็นกริด 1/${S.uvGrid} ลายจะเบลอ/แตกในเกม ลดจำนวนโพลีของ .dff ก่อนแปลงจะคมกว่า`);
 if(notes.tinted)L.push(`วัสดุที่มีสีเคลือบทับพื้นผิว ${notes.tinted} อัน — แปลงโดยไม่ใส่สีเคลือบ`);
 L.push(S.boundBones?'ผูกกับกระดูกของรถฐาน: '+S.boundBones+(S.fit?` • ปรับขนาด ${S.fit.scale.toFixed(3)}× เอียง ${S.fit.pitchDeg.toFixed(1)}° ให้ล้อตรงกับรถฐาน`:''):'⚠ ไม่พบชิ้นล้อในไฟล์ SA (ชื่อเฟรม wheel_front/wheel_rear หรือ wheel_lf… ) ล้อจึงไม่หมุน');if(S.frontSplit)L.push('หัวรถ (แฮนด์/ไฟหน้า/ฝาครอบ) ผูกกับกระดูก handlebars แยกจากโช้คล่าง — ตอนยกล้อหัวรถจะตามตัวรถ ('+S.frontSplit.upperTriangles.toLocaleString()+' สามเหลี่ยมบน / '+S.frontSplit.lowerTriangles.toLocaleString()+' ล่าง)');if(dnote)L.push(dnote);L.push('ค่าขับขี่ ฟิสิกส์ และการชน มาจากรถฐาน • ไฟล์ของแต่งของรถฐานถูกตัดออก');
 $('#saOut').textContent=L.join('\n');$('#saSavePack').hidden=false;status('แปลงเป็น dlc.rpf เสร็จ ('+kb(pack.bytes.length)+')')});
$('#saSavePack').onclick=async()=>{if(!saPack)return;await saveFile(saPack,'dlc.rpf');status('บันทึก dlc.rpf แล้ว')};
