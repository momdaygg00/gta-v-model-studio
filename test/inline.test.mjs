// DLC=dlc.rpf DFF=x.dff TXD=x.txd node test/inline.test.mjs : donor keeps everything in the system segment -> converted yft must too (flags untouched, buffers inside 256 KB pages, no overlaps, diffs only in old buffer space / patched structs)
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseDff,parseTxd} from '../rw.js';import {ctxOf,looksLikeDrawable,findDrawables} from '../yft.js';import {prepareSa,convertToYft,capacityOf} from '../sa2yft.js';
if(!process.env.DLC||!process.env.DFF||!process.env.TXD){console.log('skip inline (ตั้ง DLC= DFF= TXD=)');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);const KEY=process.env.KEY||'x64/vehicles.rpf>wave125s_mds.yft';
const base=await p.baseBytes(KEY),{groups}=prepareSa(parseDff(new Uint8Array(readFileSync(process.env.DFF))),parseTxd(new Uint8Array(readFileSync(process.env.TXD))));
const r=await convertToYft(base,groups),A=await readResource(base),B=await readResource(r.bytes);
assert.equal(B.sysFlags,A.sysFlags,'system flags unchanged');assert.equal(B.gfxFlags,A.gfxFlags,'graphics flags unchanged');assert.equal(B.data.length,A.data.length,'same size');assert.equal(B.graphicsSize,0);
const slotsOf=res=>{const c=ctxOf(res),f=c.ptr(0x30),dr=looksLikeDrawable(c,f)?f:findDrawables(c)[0],lp=c.ptr(dr+0x50),arr=c.ptr(lp),mp=c.ptr(arr),ga=c.ptr(mp+8),gc=c.u16(mp+0x10),s=[];
 for(let g=0;g<gc;g++){const gp=c.ptr(ga+8*g),vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);s.push({stride:c.u16(vb+8),vdata:c.ptr(vb+0x10),vcount:c.u32(vb+0x18),idata:c.ptr(ib+0x10),icount:c.u32(ib+8)})}return{c,s}};
const a=slotsOf(A),n=slotsOf(B),BLK=0x40000,iv=[];let used=0,maxIdx=0;
for(const s of n.s){if(!s.vcount)continue;if(s.icount>3)used++;const v=[s.vdata,s.vdata+s.vcount*s.stride],i=[s.idata,s.idata+s.icount*2];
 for(const q of [v,i]){assert(q[0]>=0&&q[1]<=B.systemSize,'pointer outside system segment');assert.equal(Math.floor(q[0]/BLK),Math.floor((q[1]-1)/BLK),'buffer crosses a 256 KB page');iv.push(q)}
 for(let k=0;k<s.icount;k++){const x=n.c.u16(s.idata+2*k);if(x>maxIdx)maxIdx=x;assert(x<s.vcount,'index out of range slot vcount='+s.vcount+' icount='+s.icount+' x='+x+' k='+k+' vdata='+s.vdata+' idata='+s.idata)}}
iv.sort((x,y)=>x[0]-y[0]);for(let k=1;k<iv.length;k++)assert(iv[k][0]>=iv[k-1][1],'buffers overlap');
const old=capacityOf(a.c,a.s),inOld=o=>old.some(([x,y])=>o>=x&&o<y);let outside=0,first=-1;for(let o=0;o<A.data.length;o++)if(A.data[o]!==B.data[o]&&!inOld(o)){outside++;if(first<0)first=o}
console.log('slots used',used,'/',n.s.length,'| changed bytes outside old buffer space:',outside,'(shader clones, geometry structs, bounds)');
// every changed byte outside the old buffers must be inside a small number of known structs: report the span
assert.equal(used,r.stats.used,'real slots');assert(outside<20000,'too many changed bytes outside old buffers: '+outside);

// no object may be referenced twice by the shader group (the game fixes each pointer up once; a shared texture stub gave "Invalid fixup" in the runner)
{const c=n.c,f=c.ptr(0x30),dr=looksLikeDrawable(c,f)?f:findDrawables(c)[0],sg=c.ptr(dr+0x10),sa=c.ptr(sg+0x10),sc=c.u16(sg+0x18),refs=new Map(),bump=(kind,p)=>{if(p<0)return;const k=kind+':'+p;refs.set(k,(refs.get(k)||0)+1)};
 for(let i=0;i<sc;i++){const sh=c.ptr(sa+8*i);bump('shader',sh);const pp=c.ptr(sh),dn=c.d[sh+0x10],dpsz=c.u16(sh+0x14);bump('params',pp);
  for(let k=0;k<dn;k++){const dp=c.ptr(pp+16*k+8);if(c.d[pp+16*k]===0){bump('stub',dp);if(dp>=0)bump('name',c.ptr(dp+0x28))}else if(!(dp>=pp&&dp<pp+dpsz))bump('other',dp)}}
 const dup=[...refs].filter(([,v])=>v>1);assert.equal(dup.length,0,'objects referenced more than once: '+dup.slice(0,5).map(x=>x[0]).join(','));console.log('shader group: ',sc,'shaders, no shared stubs/params/names')}

// every pointer inside the geometry / vertex-buffer / index-buffer structs must be unique per slot (donor: 95 distinct vertex declarations)
{const c=n.c,f=c.ptr(0x30),dr=looksLikeDrawable(c,f)?f:findDrawables(c)[0],lp=c.ptr(dr+0x50),arr=c.ptr(lp),mp=c.ptr(arr),ga=c.ptr(mp+8),gc=c.u16(mp+0x10),seen=new Map();
 for(let g=0;g<gc;g++){const gp=c.ptr(ga+8*g),vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);for(const [nm,base,len] of [['gp',gp,0x80],['vb',vb,0x40],['ib',ib,0x40]])for(let o=0;o<len;o+=8){const v=c.ptr(base+o);if(v>=0){const k=nm+(o).toString(16)+':'+v;seen.set(k,(seen.get(k)||0)+1)}}}
 const dup=[...seen].filter(([,v])=>v>1);assert.equal(dup.length,0,'geometry pointers shared between slots: '+dup.slice(0,4).map(x=>x[0]).join(','));console.log('geometry structs: all pointers unique per slot')}

// the counts stored in the geometry, vertex buffer and index buffer must agree (and the declaration must describe the stride)
{const c=n.c,f=c.ptr(0x30),dr=looksLikeDrawable(c,f)?f:findDrawables(c)[0],lp=c.ptr(dr+0x50),arr=c.ptr(lp),mp=c.ptr(arr),ga=c.ptr(mp+8),gc=c.u16(mp+0x10);
 for(let g=0;g<gc;g++){const gp=c.ptr(ga+8*g),vb=c.ptr(gp+0x18),ib=c.ptr(gp+0x38);assert.equal(c.u32(ib+8),c.u32(gp+0x58),'index count slot '+g);assert.equal(c.u32(vb+0x18),c.u16(gp+0x60),'vertex count slot '+g);assert.equal(c.u32(gp+0x58)/3,c.u32(gp+0x5C),'triangles slot '+g);assert.equal(c.u16(vb+8),c.u16(gp+0x70),'stride slot '+g);assert.equal(c.ptr(vb+0x10),c.ptr(gp+0x78),'vertex pointer slot '+g);assert.equal(c.ptr(vb+0x10),c.ptr(vb+0x20),'vertex pointer 2 slot '+g)}
 console.log('geometry counts/pointers consistent in',gc,'slots')}

// shader objects, parameter blocks (their FULL ParameterDataSize) and texture stubs must not overlap each other or the new buffers
{const c=n.c,f=c.ptr(0x30),dr=looksLikeDrawable(c,f)?f:findDrawables(c)[0],sg=c.ptr(dr+0x10),sa=c.ptr(sg+0x10),sc=c.u16(sg+0x18),reg=[];
 for(let i=0;i<sc;i++){const sh=c.ptr(sa+8*i),pp=c.ptr(sh),dn=c.d[sh+0x10],dpsz=c.u16(sh+0x14),pds=c.u16(sh+0x16);reg.push([sh,sh+0x30,'shader'+i],[pp,pp+Math.max(dpsz+4*dn,pds),'block'+i]);for(let k=0;k<dn;k++)if(c.d[pp+16*k]===0){const dp=c.ptr(pp+16*k+8);if(dp>=0)reg.push([dp,dp+0x60,'stub'+i+'.'+k])}}
 for(const q of iv)reg.push([q[0],q[1],'buffer']);reg.sort((x,y)=>x[0]-y[0]);for(let k=1;k<reg.length;k++)assert(reg[k][0]>=reg[k-1][1],'objects overlap: '+reg[k-1].join(':')+' and '+reg[k].join(':'));console.log('shader objects / blocks / stubs / buffers: no overlap (',reg.length,'regions )')}

// wheels: vertices of the SA wheel parts must be skinned to the donor's wheel bones (so they spin) -> blend index byte (2) of those vertices
{const c=n.c,cnt=new Map();for(const s of n.s){if(!s.vcount||s.icount<=3)continue;for(let v=0;v<s.vcount;v++){const k=c.d[s.vdata+v*s.stride+16+2];cnt.set(k,(cnt.get(k)||0)+1)}}
 console.log('vertices per bone index:',[...cnt].sort((x,y)=>y[1]-x[1]).slice(0,6).map(([k,v])=>k+':'+v).join(' '));if(r.stats.boundBones)for(const want of [28,12])assert(cnt.get(want)>1000,'wheel bone '+want+' has vertices')}
console.log('ok inline: flags identical, graphics segment 0, buffers',iv.length,'inside 256 KB pages, no overlap, indices in range, vertices',r.stats.vertices);
