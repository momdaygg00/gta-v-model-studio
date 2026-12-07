/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// GTA V (legacy) model reader: fragments (.yft), drawables (.ydr) and drawable dictionaries (.ydd).
// Offsets verified on a real vehicle YFT (RSC7 v162). Nothing here depends on the vtable tag (other tools write other values):
// a drawable is recognised by structure (valid pointers, plausible counts), so it also works as a finder inside .ydr/.ydd.
const TYPE_SIZE={0:0,1:4,2:4,3:8,4:4,5:8,6:12,7:16,8:4,9:4,10:4};
const SEM=['position','blendWeights','blendIndices','normal','colour0','colour1','uv0','uv1','uv2','uv3','uv4','uv5','uv6','uv7','tangent','binormal'];
const half=h=>{const s=h>>15?-1:1,e=(h>>10)&31,f=h&1023;return e===0?s*Math.pow(2,-14)*(f/1024):e===31?(f?NaN:s*Infinity):s*Math.pow(2,e-15)*(1+f/1024)};
export const joaat=s=>{let h=0;for(const c of new TextEncoder().encode(s.toLowerCase())){h=(h+c)>>>0;h=(h+(h<<10))>>>0;h=(h^(h>>>6))>>>0}h=(h+(h<<3))>>>0;h=(h^(h>>>11))>>>0;h=(h+(h<<15))>>>0;return h};
const SKIPH=new Set(['bumpsampler','specsampler','dirtsampler','normalsampler','envsampler','heightsampler','detailsampler','specularsampler'].map(s=>joaat(s)));
const LODS=[['high',0x50],['med',0x58],['low',0x60],['vlow',0x68]];
export function ctxOf(res){const d=res.data,len=d.length,dv=new DataView(d.buffer,d.byteOffset,len),sysSize=res.systemSize;
 const u16=o=>o>=0&&o+2<=len?dv.getUint16(o,true):0,u32=o=>o>=0&&o+4<=len?dv.getUint32(o,true):0,f32=o=>o>=0&&o+4<=len?dv.getFloat32(o,true):0;
 const ptr=o=>{const lo=u32(o),hi=u32(o+4);if(hi!==0||lo===0)return -1;const s=lo>>>28,off=lo&0x0FFFFFFF,p=s===5?off:s===6?sysSize+off:-1;return p>=0&&p<len?p:-1};
 const cstr=o=>{let e=o;while(e<len&&d[e]&&e-o<128)e++;return new TextDecoder().decode(d.subarray(o,e))};return{d,len,u16,u32,f32,ptr,cstr,sysSize}}
function geomOk(c,gp){if(gp<0)return false;const vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);if(vb<0||ib<0)return false;const stride=c.u16(vb+8),vc=c.u32(vb+0x18),ic=c.u32(ib+8);
 return stride>=4&&stride<=256&&vc>0&&vc<2e6&&ic>0&&ic<6e6&&c.ptr(vb+0x10)>=0&&c.ptr(ib+0x10)>=0&&c.ptr(vb+0x30)>=0}
export function looksLikeDrawable(c,dr,needHigh=false){if(dr<0||dr+0x70>c.len)return false;
 for(const [lod,off] of LODS){if(needHigh&&lod!=='high')continue;const lp=c.ptr(dr+off);if(lp<0)continue;const arr=c.ptr(lp),cnt=c.u16(lp+8);if(arr<0||cnt<1||cnt>64)continue;const mp=c.ptr(arr);if(mp<0)continue;const ga=c.ptr(mp+8),gc=c.u16(mp+0x10);if(ga<0||gc<1||gc>2048)continue;if(geomOk(c,c.ptr(ga)))return true}return false}
export function findDrawables(c,max=512){const out=[];for(let o=0;o+0x70<=c.len&&out.length<max;o+=16){let q=false;for(const [,off] of LODS)if((c.u32(o+off)>>>28)===5&&c.u32(o+off+4)===0){q=true;break}if(q&&(!out.length||o-out[out.length-1]>=0xA0)&&looksLikeDrawable(c,o,true))out.push(o)}return out}
function readDrawable(c,dr,st){const H=joaat('diffusesampler'),H2=joaat('texturesampler'),base=st.shaders.length,sg=c.ptr(dr+0x10);
 if(sg>=0){if(st.embedded<0)st.embedded=c.ptr(sg+0x08);const sa=c.ptr(sg+0x10),sc=c.u16(sg+0x18);
  for(let i=0;i<sc&&sa>=0&&sc<512;i++){const s=c.ptr(sa+8*i);let diffuse=null,alt=null,any=null;if(s>=0){const pp=c.ptr(s),n=c.d[s+0x10],psz=c.u16(s+0x14);
   if(pp>=0)for(let k=0;k<n;k++){if(c.d[pp+16*k]!==0)continue;const h=c.u32(pp+psz+4*k);const tp=c.ptr(pp+16*k+8),nm=tp>=0?c.ptr(tp+0x28):-1;if(nm<0)continue;if(h===H)diffuse=c.cstr(nm);else if(h===H2)alt=c.cstr(nm);else if(any===null&&!SKIPH.has(h))any=c.cstr(nm)}diffuse=diffuse??alt??any}st.shaders.push({diffuse})}}
 const b={min:[c.f32(dr+0x30),c.f32(dr+0x34),c.f32(dr+0x38)],max:[c.f32(dr+0x40),c.f32(dr+0x44),c.f32(dr+0x48)]};
 st.bmin=st.bmin?st.bmin.map((v,i)=>Math.min(v,b.min[i])):b.min;st.bmax=st.bmax?st.bmax.map((v,i)=>Math.max(v,b.max[i])):b.max;
 if(!st.center){st.center=[c.f32(dr+0x20),c.f32(dr+0x24),c.f32(dr+0x28)];st.radius=c.f32(dr+0x2C)}
 for(const [lod,off] of LODS){const lp=c.ptr(dr+off);if(lp<0)continue;const arr=c.ptr(lp),cnt=c.u16(lp+8);if(arr<0||cnt<1||cnt>64)continue;st.lods[lod]??=[];st.gi[lod]??=0;
  for(let m=0;m<cnt;m++){const mp=c.ptr(arr+8*m);if(mp<0)continue;const ga=c.ptr(mp+8),gc=c.u16(mp+0x10),smp=c.ptr(mp+0x20),model={geoms:[]};if(ga<0)continue;
   for(let g=0;g<gc&&g<2048;g++){const gp=c.ptr(ga+8*g);if(!geomOk(c,gp))continue;const vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38),stride=c.u16(vb+8),vcount=c.u32(vb+0x18),vdata=c.ptr(vb+0x10),info=c.ptr(vb+0x30),icount=c.u32(ib+8),idata=c.ptr(ib+0x10);
    if(vdata+vcount*stride>c.len||idata+2*icount>c.len)continue;
    const flags=c.u32(info),tlo=c.u32(info+8),thi=c.u32(info+12);let at=0;const L={};
    for(let s=0;s<16;s++)if(flags>>s&1){const t=(s<8?tlo>>(4*s):thi>>(4*(s-8)))&15;L[SEM[s]]={off:at,type:t};at+=TYPE_SIZE[t]}
    if(at!==stride)for(const k of Object.keys(L))if(k!=='position')delete L[k]; // unknown layout: keep position only
    if(!L.position||at!==stride&&!(L.position.off===0))L.position={off:0,type:6};
    const pos=new Float32Array(vcount*3),nor=new Float32Array(vcount*3),uv=new Float32Array(vcount*2),P=L.position;
    for(let v=0;v<vcount;v++){const o=vdata+v*stride;
     if(P.type===6||P.type===7){pos[3*v]=c.f32(o+P.off);pos[3*v+1]=c.f32(o+P.off+4);pos[3*v+2]=c.f32(o+P.off+8)}else if(P.type===3){pos[3*v]=half(c.u16(o+P.off));pos[3*v+1]=half(c.u16(o+P.off+2));pos[3*v+2]=half(c.u16(o+P.off+4))}
     if(L.normal?.type===6){nor[3*v]=c.f32(o+L.normal.off);nor[3*v+1]=c.f32(o+L.normal.off+4);nor[3*v+2]=c.f32(o+L.normal.off+8)}
     if(L.uv0?.type===5){uv[2*v]=c.f32(o+L.uv0.off);uv[2*v+1]=c.f32(o+L.uv0.off+4)}else if(L.uv0?.type===1){uv[2*v]=half(c.u16(o+L.uv0.off));uv[2*v+1]=half(c.u16(o+L.uv0.off+2))}}
    const idx=new Uint16Array(icount);for(let i=0;i<icount;i++)idx[i]=c.u16(idata+2*i);
    model.geoms.push({index:st.gi[lod]++,lod,shader:smp>=0?base+c.u16(smp+2*g):-1,idataOff:idata,vdataOff:vdata,stride,vertexCount:vcount,positions:pos,normals:nor,uvs:uv,indices:idx,layout:Object.keys(L)})}
   st.lods[lod].push(model)}}}
export function parseFragment(res){const c=ctxOf(res);let list;const frag=c.ptr(0x30);
 if(looksLikeDrawable(c,frag))list=[frag];else if(looksLikeDrawable(c,0))list=[0];else list=findDrawables(c);
 if(!list.length)throw new Error(`ไม่พบโมเดล (เรขาคณิต) ในไฟล์นี้ — RSC v${res.version}; อาจเป็นฉบับ Enhanced/Gen9 หรือโครงสร้างที่ยังไม่รองรับ`);
 const st={shaders:[],lods:{},gi:{},embedded:-1};for(const dr of list)readDrawable(c,dr,st);
 return{bounds:{center:st.center,radius:st.radius,min:st.bmin,max:st.bmax},lods:st.lods,shaders:st.shaders,embedded:st.embedded,drawables:list.length}}
