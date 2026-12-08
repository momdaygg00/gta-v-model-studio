/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// GTA San Andreas / RenderWare 3.x readers: .dff (model) and .txd (textures, D3D8/D3D9). Verified on a real NRG-500 mod.
import {decodeTexture} from './ytd.js';
const T={STRUCT:1,STRING:2,EXT:3,TEXTURE:6,MATERIAL:7,MATLIST:8,FRAMELIST:0x0E,GEOMETRY:0x0F,CLUMP:0x10,ATOMIC:0x14,TEXNATIVE:0x15,TEXDICT:0x16,GEOMLIST:0x1A,NODENAME:0x253F2FE,BINMESH:0x50E};
function view(b){return new DataView(b.buffer,b.byteOffset,b.byteLength)}
function* kids(dv,o,end){while(o+12<=end){const t=dv.getUint32(o,true),s=dv.getUint32(o+4,true);if(o+12+s>end)return;yield{t,s,o:o+12,end:o+12+s,ver:dv.getUint32(o+8,true)};o+=12+s}}
const cstr=(b,o,e)=>{let i=o;while(i<e&&b[i])i++;return new TextDecoder('latin1').decode(b.subarray(o,i))};
function readString(b,dv,ch){return cstr(b,ch.o,ch.end)}
// ---------------- TXD ----------------
export function parseTxd(b){const dv=view(b);const root=[...kids(dv,0,b.length)].find(c=>c.t===T.TEXDICT);if(!root)throw new Error('ไม่ใช่ไฟล์ .txd (ไม่พบ Texture Dictionary)');const out=[];
 for(const c of kids(dv,root.o,root.end)){if(c.t!==T.TEXNATIVE)continue;const st=[...kids(dv,c.o,c.end)].find(k=>k.t===T.STRUCT);if(!st)continue;let p=st.o;
  const platform=dv.getUint32(p,true);p+=8;const name=cstr(b,p,p+32),mask=cstr(b,p+32,p+64);p+=64;
  if(platform!==8&&platform!==9)throw new Error('TXD แบบแพลตฟอร์ม '+platform+' ยังไม่รองรับ (รองรับ PC D3D8/D3D9)');
  const rf=dv.getUint32(p,true),d3d=dv.getUint32(p+4,true),width=dv.getUint16(p+8,true),height=dv.getUint16(p+10,true),depth=b[p+12],mips=b[p+13];p+=platform===9?16:16;
  const fourcc=d3d>0xFFFF?String.fromCharCode(d3d&255,(d3d>>8)&255,(d3d>>16)&255,d3d>>>24):'';
  let format=null;if(fourcc==='DXT1')format='dxt1';else if(fourcc==='DXT3')format='dxt3';else if(fourcc==='DXT5')format='dxt5';
  let palette=null;if(rf&0x2000||rf&0x4000){const n=rf&0x2000?256:16;palette=b.subarray(p,p+n*4);p+=n*4}
  const lv=[];{let q=p;for(let m=0;m<Math.max(1,mips);m++){if(q+4>c.end)break;const sz=dv.getUint32(q,true);q+=4;lv.push(b.subarray(q,q+sz));q+=sz}}const data=lv[0];let tex={name,mask,width,height,depth,mips,format,data,levels:lv};
  if(!format){ // uncompressed
   if(palette){const rgba=new Uint8Array(width*height*4),idx=rf&0x2000?data:null;for(let i=0;i<width*height;i++){const k=idx?idx[i]:((i&1)?data[i>>1]>>4:data[i>>1]&15);rgba[4*i]=palette[4*k];rgba[4*i+1]=palette[4*k+1];rgba[4*i+2]=palette[4*k+2];rgba[4*i+3]=palette[4*k+3]}tex.rgba=rgba}
   else if(depth===32){const rgba=new Uint8Array(width*height*4);for(let i=0;i<width*height;i++){rgba[4*i]=data[4*i+2];rgba[4*i+1]=data[4*i+1];rgba[4*i+2]=data[4*i];rgba[4*i+3]=(rf&0xF00)===0x600?255:data[4*i+3]}tex.rgba=rgba}
   else if(depth===16){const rgba=new Uint8Array(width*height*4),fmt=rf&0xF00;for(let i=0;i<width*height;i++){const v=data[2*i]|data[2*i+1]<<8;
     if(fmt===0x100){rgba[4*i]=((v>>10)&31)*255/31;rgba[4*i+1]=((v>>5)&31)*255/31;rgba[4*i+2]=(v&31)*255/31;rgba[4*i+3]=v&0x8000?255:0}
     else if(fmt===0x300){rgba[4*i]=((v>>8)&15)*17;rgba[4*i+1]=((v>>4)&15)*17;rgba[4*i+2]=(v&15)*17;rgba[4*i+3]=(v>>12)*17}
     else{rgba[4*i]=((v>>11)&31)*255/31;rgba[4*i+1]=((v>>5)&63)*255/63;rgba[4*i+2]=(v&31)*255/31;rgba[4*i+3]=255}}tex.rgba=rgba}
   else throw new Error('รูปแบบพื้นผิว '+name+' (rf=0x'+rf.toString(16)+', depth='+depth+') ยังไม่รองรับ')}
  else{const dec=decodeTexture(data,{width,height,format,data:0});if(!dec)throw new Error('ถอดรหัสพื้นผิว '+name+' ไม่ได้');tex.rgba=dec.rgba}
  out.push(tex)}return out}
// ---------------- DFF ----------------
function readMaterial(b,dv,ch){const st=[...kids(dv,ch.o,ch.end)];const s=st.find(k=>k.t===T.STRUCT);const flags=dv.getUint32(s.o,true),color=[b[s.o+4],b[s.o+5],b[s.o+6],b[s.o+7]],textured=dv.getUint32(s.o+12,true);
 const m={color,texture:null,mask:null};if(textured){const tx=st.find(k=>k.t===T.TEXTURE);if(tx){const ss=[...kids(dv,tx.o,tx.end)].filter(k=>k.t===T.STRING);m.texture=ss[0]?readString(b,dv,ss[0]):null;m.mask=ss[1]?readString(b,dv,ss[1]):null}}return m}
function readGeometry(b,dv,ch){const parts=[...kids(dv,ch.o,ch.end)],st=parts.find(k=>k.t===T.STRUCT);let p=st.o;const flags=dv.getUint32(p,true),nTri=dv.getUint32(p+4,true),nVert=dv.getUint32(p+8,true),nMorph=dv.getUint32(p+12,true);p+=16;
 if(ch.ver<0x1003FFFF&&((ch.ver>>14)&0x3FF00)+0x30000<0x34000)p+=12;
 if(flags&0x01000000)throw new Error('DFF แบบ native (คอนโซล) ยังไม่รองรับ');
 let colors=null;if(flags&0x8){colors=b.subarray(p,p+nVert*4);p+=nVert*4}
 let uvSets=(flags>>16)&0xFF;if(!uvSets)uvSets=(flags&0x80)?2:(flags&0x4)?1:0;const uvs=[];for(let s=0;s<uvSets;s++){const a=new Float32Array(nVert*2);for(let i=0;i<nVert*2;i++)a[i]=dv.getFloat32(p+4*i,true);uvs.push(a);p+=nVert*8}
 const tri=new Uint32Array(nTri*4);for(let i=0;i<nTri;i++){const v2=dv.getUint16(p,true),v1=dv.getUint16(p+2,true),mat=dv.getUint16(p+4,true),v3=dv.getUint16(p+6,true);tri[4*i]=v1;tri[4*i+1]=v2;tri[4*i+2]=v3;tri[4*i+3]=mat;p+=8}
 let positions=null,normals=null,sphere=null;for(let m=0;m<nMorph;m++){const sp=[0,1,2,3].map(i=>dv.getFloat32(p+4*i,true)),hasV=dv.getUint32(p+16,true),hasN=dv.getUint32(p+20,true);p+=24;
  let pos=null,nor=null;if(hasV){pos=new Float32Array(nVert*3);for(let i=0;i<nVert*3;i++)pos[i]=dv.getFloat32(p+4*i,true);p+=nVert*12}if(hasN){nor=new Float32Array(nVert*3);for(let i=0;i<nVert*3;i++)nor[i]=dv.getFloat32(p+4*i,true);p+=nVert*12}
  if(m===0){positions=pos;normals=nor;sphere=sp}}
 const ml=parts.find(k=>k.t===T.MATLIST),materials=[];if(ml){const kk=[...kids(dv,ml.o,ml.end)];for(const k of kk)if(k.t===T.MATERIAL)materials.push(readMaterial(b,dv,k))}
 let strips=null;const ext=parts.find(k=>k.t===T.EXT);if(ext){const bm=[...kids(dv,ext.o,ext.end)].find(k=>k.t===T.BINMESH);if(bm){const kind=dv.getUint32(bm.o,true),nm=dv.getUint32(bm.o+4,true);let q=bm.o+12;strips={kind,meshes:[]};for(let i=0;i<nm;i++){const n=dv.getUint32(q,true),mi=dv.getUint32(q+4,true);q+=8;const idx=new Uint32Array(n);for(let j=0;j<n;j++)idx[j]=dv.getUint32(q+4*j,true);q+=4*n;strips.meshes.push({material:mi,indices:idx})}}}
 return{flags,vertexCount:nVert,triangleCount:nTri,positions,normals,uvs:uvs[0]||null,colors,tri,materials,sphere,strips}}
export function parseDff(b){const dv=view(b);const clump=[...kids(dv,0,b.length)].find(c=>c.t===T.CLUMP);if(!clump)throw new Error('ไม่ใช่ไฟล์ .dff (ไม่พบ Clump)');
 const frames=[],geometries=[],atomics=[];
 for(const c of kids(dv,clump.o,clump.end)){
  if(c.t===T.FRAMELIST){const ch=[...kids(dv,c.o,c.end)],st=ch[0],n=dv.getUint32(st.o,true);let p=st.o+4;
   for(let i=0;i<n;i++){const f=[];for(let k=0;k<12;k++)f.push(dv.getFloat32(p+4*k,true));frames.push({rot:f.slice(0,9),pos:f.slice(9,12),parent:dv.getInt32(p+48,true),name:''});p+=56}
   const exts=ch.filter(k=>k.t===T.EXT);exts.forEach((e,i)=>{if(!frames[i])return;const nn=[...kids(dv,e.o,e.end)].find(k=>k.t===T.NODENAME);if(nn)frames[i].name=cstr(b,nn.o,nn.end)})}
  else if(c.t===T.GEOMLIST){for(const g of kids(dv,c.o,c.end))if(g.t===T.GEOMETRY)geometries.push(readGeometry(b,dv,g))}
  else if(c.t===T.ATOMIC){const st=[...kids(dv,c.o,c.end)].find(k=>k.t===T.STRUCT);atomics.push({frame:dv.getUint32(st.o,true),geometry:dv.getUint32(st.o+4,true),flags:dv.getUint32(st.o+8,true)})}}
 // world matrix per frame (rows: right, up, at, pos)
 const world=new Array(frames.length);const mul=(a,p)=>{ // a = parent world {r,t}, p local {r,t}
  const r=[],R=(m,i,j)=>m[3*i+j];for(let i=0;i<3;i++)for(let j=0;j<3;j++){r[3*i+j]=R(p.r,i,0)*R(a.r,0,j)+R(p.r,i,1)*R(a.r,1,j)+R(p.r,i,2)*R(a.r,2,j)}
  const t=[0,1,2].map(j=>p.t[0]*R(a.r,0,j)+p.t[1]*R(a.r,1,j)+p.t[2]*R(a.r,2,j)+a.t[j]);return{r,t}};
 const get=i=>{if(world[i])return world[i];const f=frames[i],loc={r:f.rot,t:f.pos};return world[i]=f.parent>=0&&f.parent!==i&&f.parent<frames.length?mul(get(f.parent),loc):loc};
 frames.forEach((_,i)=>get(i));frames.forEach((f,i)=>f.world=world[i]);
 return{frames,geometries,atomics,version:clump.ver}}
// vertex of geometry transformed by a frame world matrix
export function transformPoint(w,x,y,z){return[x*w.r[0]+y*w.r[3]+z*w.r[6]+w.t[0],x*w.r[1]+y*w.r[4]+z*w.r[7]+w.t[1],x*w.r[2]+y*w.r[5]+z*w.r[8]+w.t[2]]}
