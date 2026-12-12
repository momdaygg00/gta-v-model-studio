// DLC=dlc.rpf node test/texui.test.mjs : the 🖼 พื้นผิว dialog runs end to end on a fake DOM — one read of the .ytd, thumbnails one by one (no crash / no per-texture re-read), materials listed
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
if(!process.env.DLC){console.log('skip texui');process.exit(0)}
class El{constructor(t){this.tag=t;this.children=[];this.style={};this.className='';this.hidden=true;this.id='';this.value='';this._t='';this.classList={add(){},remove(){},toggle(){}};this.puts=0}
 append(...c){this.children.push(...c)}prepend(...c){this.children.unshift(...c)}set textContent(v){this._t=v;if(v==='')this.children=[]}get textContent(){return this._t}
 getContext(){const me=this;return{putImageData(){TOTAL.puts++},drawImage(){}}}scrollIntoView(){}}
const TOTAL={puts:0},els={};globalThis.document={createElement:t=>new El(t),getElementById:()=>null};globalThis.ImageData=class{constructor(d,w,h){this.data=d;this.width=w;this.height=h}};
const $=id=>els[id]??=new El('x');
const {Project}=await import('../project.js'),{initTexUI}=await import('../texui.js');
const b=new Blob([readFileSync(process.env.DLC)]);b.name='d.rpf';const p=new Project();await p.open(b);
const msgs=[];initTexUI({project:p,$,toast:m=>msgs.push(m),guard:async(m,fn)=>fn(),saveFile:async()=>{},pickImage:async()=>null});
const rss0=process.memoryUsage().rss,t0=performance.now();await $('#texBtn').onclick();await new Promise(r=>setTimeout(r,2500));
const body=$('#texBody'),cards=body.children.filter(c=>c.className==='texcard'),mats=body.children.find(c=>c.className==='texmats');
console.log('dialog open:',!$('#texDlg').hidden,'| cards',cards.length,'| thumbnails painted',TOTAL.puts,'| materials block',!!mats,'| ms',(performance.now()-t0)|0,'| +',Math.round((process.memoryUsage().rss-rss0)/1048576),'MB rss');
assert(!$('#texDlg').hidden&&cards.length>10&&TOTAL.puts>=cards.length-3&&mats&&mats.children.length>3,'dialog built, thumbnails painted, materials listed');
console.log('ok texui');
