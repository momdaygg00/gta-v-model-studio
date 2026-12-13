// DLC=dlc.rpf node test/bestfit.test.mjs : pictures put into a donor .ytd take the sharpest version their slot allows (BGRA when a free slot is big enough, else best DXT)
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseYtd,decodeTexture} from '../ytd.js';import {buildSaYtd} from '../sa2yft.js';
if(!process.env.DLC){console.log('skip bestfit');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);
const donor=await p.baseBytes(process.env.YTD||'x64/vehicles.rpf>wave125s_mds.ytd');
let s=7;const rnd=()=>(s=(s*1664525+1013904223)>>>0)/4294967296;
const make=(w,h,alpha)=>{const a=new Uint8Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=4*(y*w+x),u=x/w,v=y/h;a[o]=128+100*Math.sin(u*9+v*4);a[o+1]=128+100*Math.sin(v*11-u*3);a[o+2]=128+100*Math.cos(u*5+v*7);
 if(Math.abs(u-.5)<.01||Math.abs(v-.3)<.008){a[o]=a[o+1]=a[o+2]=10}if(((x>>2)+(y>>2))%2===0&&u<.3&&v>.6){a[o]=a[o+1]=a[o+2]=245}a[o+3]=alpha&&u>.8?100:255}return a};
const psnr=(A,B)=>{let e=0,n=0;for(let i=0;i<A.length;i+=4)for(let c=0;c<3;c++){const d=A[i+c]-B[i+c];e+=d*d;n++}return e?10*Math.log10(255*255/(e/n)):99};
const imgs=[{name:'zzdec1',w:1024,h:1024,rgba:make(1024,1024,false)},{name:'zzdec2',w:512,h:512,rgba:make(512,512,false)},{name:'zzdec3',w:256,h:256,rgba:make(256,256,true)},{name:'zzdec4',w:3264,h:1632,rgba:make(3264,1632,false)}];
const r=await buildSaYtd([],imgs.map(i=>i.name),donor,imgs);assert(r.stats.inPlace);
const res=await readResource(r.bytes),y=parseYtd(res);let worst=99;
for(const im of imgs){const t=y.textures.get(im.name),d=decodeTexture(res.data,t);assert(t&&d,im.name+' อยู่ใน ytd');
 // compare against the source scaled to the stored size (box filter) so a smaller stored size is judged fairly
 let src=im.rgba,sw=im.w,sh=im.h;while(sw>d.width){const n=new Uint8Array((sw>>1)*(sh>>1)*4),nw=sw>>1;for(let yy=0;yy<(sh>>1);yy++)for(let x=0;x<nw;x++)for(let c=0;c<4;c++)n[4*(yy*nw+x)+c]=(src[4*(2*yy*sw+2*x)+c]+src[4*(2*yy*sw+2*x+1)+c]+src[4*((2*yy+1)*sw+2*x)+c]+src[4*((2*yy+1)*sw+2*x+1)+c]+2)>>2;src=n;sw=nw;sh>>=1}
 const q=psnr(src,d.rgba);worst=Math.min(worst,q);console.log(im.name,im.w+'x'+im.h,'→ stored',d.width+'x'+d.height,t.format,'levels',t.levels,'PSNR',q.toFixed(1),'dB')}
assert(worst>30,'every picture stays sharp (PSNR>30 dB) — worst '+worst);
// textures that are not ours are untouched (names / sizes of the donor's other slots)
const before=parseYtd(await readResource(donor));let same=0;for(const [n,t] of before.textures){if(y.textures.has(n)&&!imgs.some(i=>i.name===n)){const a=y.textures.get(n);if(a.width===t.width&&a.height===t.height&&a.format===t.format)same++}}
console.log('donor textures kept as they were:',same,'of',before.textures.size);console.log('ok bestfit');
// pictures instead of a .txd go through the same path (mergeTxd → buildSaYtd) and the result reports the final sizes
{const {mergeTxd}=await import('../sa2yft.js');const txd=mergeTxd([],imgs),r2=await buildSaYtd(txd,imgs.map(i=>i.name),donor,[]);
 assert(r2.stats.sizes&&r2.stats.sizes.length===imgs.length,'sizes reported');const big=r2.stats.sizes.find(x=>x.name==='zzdec4');assert(big.srcW===3264&&big.w<big.srcW,'the 3264 picture was reduced to fit: '+JSON.stringify(big));
 const y2=parseYtd(await readResource(r2.bytes));for(const im of imgs)assert(y2.textures.has(im.name),im.name+' present');console.log('ok pictures-as-txd sizes:',r2.stats.sizes.map(x=>x.name+' '+x.srcW+'x'+x.srcH+'→'+x.w+'x'+x.h+' '+x.format).join(' | '))}
