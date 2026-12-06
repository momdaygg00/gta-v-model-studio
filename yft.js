// GTA V (legacy, RSC7 v162) fragment/drawable geometry reader. Offsets verified against a real YFT (wave125s_mds.yft).
// Input: result of readResource() -> {system, graphics, systemSize}. Pointers: 0x5xxxxxxx = system, 0x6xxxxxxx = graphics.
const TYPE_SIZE={0:0,1:4,2:4,3:8,4:4,5:8,6:12,7:16,8:4,9:4,10:4};
const SEM=['position','blendWeights','blendIndices','normal','colour0','colour1','uv0','uv1','uv2','uv3','uv4','uv5','uv6','uv7','tangent','binormal'];
const half=h=>{const s=h>>15?-1:1,e=(h>>10)&31,f=h&1023;return e===0?s*Math.pow(2,-14)*(f/1024):e===31?(f?NaN:s*Infinity):s*Math.pow(2,e-15)*(1+f/1024)};
export const joaat=s=>{let h=0;for(const c of new TextEncoder().encode(s.toLowerCase())){h=(h+c)>>>0;h=(h+(h<<10))>>>0;h=(h^(h>>>6))>>>0}h=(h+(h<<3))>>>0;h=(h^(h>>>11))>>>0;h=(h+(h<<15))>>>0;return h};
export function parseFragment(res){
 const d=res.data,dv=new DataView(d.buffer,d.byteOffset,d.byteLength),sysSize=res.systemSize;
 const u16=o=>dv.getUint16(o,true),u32=o=>dv.getUint32(o,true),f32=o=>dv.getFloat32(o,true);
 const ptr=o=>{const lo=u32(o),hi=u32(o+4);if(hi!==0||lo===0)return -1;const s=lo>>>28,off=lo&0x0FFFFFFF;return s===5?off:s===6?sysSize+off:-1};
 const tag=o=>String.fromCharCode(...d.subarray(o,o+4));
 if(tag(0)!=='FRAG')throw new Error('ไม่ใช่ fragment (YFT) — signature ไม่ตรง');
 const dr=ptr(0x30);if(dr<0)throw new Error('ไม่พบ drawable ใน fragment');
 const bounds={center:[f32(dr+0x20),f32(dr+0x24),f32(dr+0x28)],radius:f32(dr+0x2C),min:[f32(dr+0x30),f32(dr+0x34),f32(dr+0x38)],max:[f32(dr+0x40),f32(dr+0x44),f32(dr+0x48)]};
 const H_DIFF=joaat('diffusesampler'),cstr=o=>{let e=o;while(d[e]&&e-o<128)e++;return new TextDecoder().decode(d.subarray(o,e))},shaders=[];
 const sg=ptr(dr+0x10);if(sg>=0){const sa=ptr(sg+0x10),sc=u16(sg+0x18);for(let i=0;i<sc&&sa>=0&&sc<512;i++){const s=ptr(sa+8*i);let diffuse=null;if(s>=0){const pp=ptr(s),n=d[s+0x10],psz=u16(s+0x14);if(pp>=0)for(let k=0;k<n;k++)if(d[pp+16*k]===0&&u32(pp+psz+4*k)===H_DIFF){const tp=ptr(pp+16*k+8),nm=tp>=0?ptr(tp+0x28):-1;if(nm>=0)diffuse=cstr(nm)}}shaders.push({diffuse})}}
 const geometries=[];const lists=[['high',0x50],['med',0x58],['low',0x60],['vlow',0x68]];const lods={};
 for(const [lod,off] of lists){const lp=ptr(dr+off);if(lp<0)continue;const arr=ptr(lp),cnt=u16(lp+8);if(arr<0)continue;lods[lod]=[];
  for(let m=0;m<cnt;m++){const mp=ptr(arr+8*m);if(mp<0)continue;const ga=ptr(mp+8),gc=u16(mp+0x10),smp=ptr(mp+0x20),model={geoms:[]};
   for(let g=0;g<gc;g++){const gp=ptr(ga+8*g);if(gp<0||tag(gp)!=='MESH')continue;
    const vb=ptr(gp+0x18),ib=ptr(gp+0x38);if(vb<0||ib<0)continue;
    const stride=u16(vb+8),vcount=u32(vb+0x18),vdata=ptr(vb+0x10),info=ptr(vb+0x30),icount=u32(ib+8),idata=ptr(ib+0x10);
    if(vdata<0||idata<0||info<0)continue;
    const flags=u32(info),tlo=u32(info+8),thi=u32(info+12);let at=0;const layout={};
    for(let s=0;s<16;s++)if(flags>>s&1){const t=(s<8?tlo>>(4*s):thi>>(4*(s-8)))&15;layout[SEM[s]]={off:at,type:t};at+=TYPE_SIZE[t]}
    if(at!==stride)throw new Error(`stride ไม่ตรง (${at} ≠ ${stride}) ที่ geometry ${g}`);
    const pos=new Float32Array(vcount*3),nor=new Float32Array(vcount*3),uv=new Float32Array(vcount*2);const L=layout;
    for(let v=0;v<vcount;v++){const b=vdata+v*stride;
     if(L.position?.type===6){pos[3*v]=f32(b+L.position.off);pos[3*v+1]=f32(b+L.position.off+4);pos[3*v+2]=f32(b+L.position.off+8)}
     if(L.normal?.type===6){nor[3*v]=f32(b+L.normal.off);nor[3*v+1]=f32(b+L.normal.off+4);nor[3*v+2]=f32(b+L.normal.off+8)}
     if(L.uv0?.type===5){uv[2*v]=f32(b+L.uv0.off);uv[2*v+1]=f32(b+L.uv0.off+4)}else if(L.uv0?.type===1){uv[2*v]=half(u16(b+L.uv0.off));uv[2*v+1]=half(u16(b+L.uv0.off+2))}}
    const idx=new Uint16Array(icount);for(let i=0;i<icount;i++)idx[i]=u16(idata+2*i);
    model.geoms.push({index:g,shader:smp>=0?u16(smp+2*g):-1,idataOff:idata,vertexCount:vcount,positions:pos,normals:nor,uvs:uv,indices:idx,layout:Object.keys(L)})}
   lods[lod].push(model)}}
 return{bounds,lods,shaders}}

