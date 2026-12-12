// DLC=donor.rpf KEY=x64/vehicles.rpf>name.yft : list / replace / solid / add on the donor's own .ytd
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseYtd} from '../ytd.js';import {joaat} from '../yft.js';
import {listTextures,textureRgba,replaceTexture,solidTexture,addTexture,yftTextureNames} from '../texman.js';
if(!process.env.DLC){console.log('skip texman');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='d.rpf';const p=new Project();await p.open(b);const K=process.env.KEY||'x64/vehicles.rpf>donorbike.yft';
const ytd=await p.baseBytes(K.replace('.yft','.ytd')),yft=await p.baseBytes(K),used=await yftTextureNames(yft),list=await listTextures(ytd);
console.log('textures',list.length,'asked by the model',used.size);assert(list.length>10&&used.size>3);
const img=(w,h,c)=>{const r=new Uint8Array(w*h*4);for(let i=0;i<r.length;i+=4){r.set(c,i)}return{w,h,rgba:r}};
const big=list.filter(t=>t.width>=256&&t.format.startsWith('dxt')).sort((a,b)=>b.capacity-a.capacity)[0];assert(big,'a big dxt texture');
const A=await readResource(ytd);
// replace with a red picture of another size: keeps the old size, becomes red
const r1=await replaceTexture(ytd,big.name,img(300,200,[250,10,10,255]));const px1=await textureRgba(r1.bytes,big.name);const px0=await textureRgba(ytd,big.name);assert.equal(px1.width,px0.width,'same decoded size as before');assert(px1.rgba[0]>200&&px1.rgba[1]<40,'red');
const B=await readResource(r1.bytes);assert.equal(B.sysFlags,A.sysFlags);assert.equal(B.gfxFlags,A.gfxFlags);assert.equal(B.data.length,A.data.length);
// solid
const r2=await solidTexture(r1.bytes,big.name,'#00ff00');const px2=await textureRgba(r2.bytes,big.name);assert(px2.rgba[1]>200&&px2.rgba[0]<40,'green');
// add a new texture name into an unused slot, then it can be found + sorted
const r3=await addTexture(r2.bytes,'my_new_tex',img(64,64,[10,10,250,255]),used);const px3=await textureRgba(r3.bytes,'my_new_tex');assert(px3&&px3.rgba[2]>200,'blue');
const C=await readResource(r3.bytes),dv=new DataView(C.data.buffer,C.data.byteOffset,C.data.length),n=dv.getUint16(0x38,true),harr=dv.getUint32(0x20,true)-0x50000000;let prev=-1;for(let i=0;i<n;i++){const h=dv.getUint32(harr+4*i,true);assert(h>=prev);prev=h}
assert(parseYtd(C).textures.has('my_new_tex'));assert.equal(joaat('my_new_tex'),joaat('MY_NEW_TEX'));
// the textures a model uses are untouched
for(const nm of used){const t0=await textureRgba(ytd,nm),t1=await textureRgba(r3.bytes,nm);if(!t0||nm===big.name.toLowerCase())continue;assert.equal(Buffer.compare(Buffer.from(t0.rgba),Buffer.from(t1.rgba)),0,'unchanged '+nm)}
console.log('ok texman',big.name,big.width+'x'+big.height,'->',r1.format);
// materials of the model (shader names + the textures they use)
{const {listMaterials}=await import('../texman.js');const m=await listMaterials(yft);console.log('materials',m.length,m.map(x=>x.shader).filter((v,i,a)=>a.indexOf(v)===i).join(','));assert(m.length>3&&m.every(x=>x.textures.length>=0));assert(m.some(x=>x.known),'at least one shader name is recognised');console.log('ok materials')}
