/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// RPF7 reader + RSC7 resource info. No DOM; runs in browser and Node 18+.
// Encryption: NONE/OPEN and AES (user-supplied 32-byte key). NG is detected but not supported.
export const ENC={NONE:0,OPEN:0x4E45504F,AES:0x0FFFFFF9,NG:0x0FEFFFFF};
const SB=new Uint8Array(256),ISB=new Uint8Array(256);
(()=>{const rl=(q,n)=>((q<<n)|(q>>(8-n)))&255;let p=1,q=1;do{p=(p^((p<<1)&255)^(p&128?0x1B:0))&255;q^=q<<1;q^=q<<2;q^=q<<4;q&=255;if(q&128)q^=0x09;const x=q^rl(q,1)^rl(q,2)^rl(q,3)^rl(q,4);SB[p]=(x^0x63)&255;ISB[SB[p]]=p}while(p!==1);SB[0]=0x63;ISB[0x63]=0})();
const gm=(a,b)=>{let r=0;while(b){if(b&1)r^=a;a=((a<<1)^(a&128?0x11B:0))&255;b>>=1}return r};
const M9=new Uint8Array(256),M11=new Uint8Array(256),M13=new Uint8Array(256),M14=new Uint8Array(256);
for(let i=0;i<256;i++){M9[i]=gm(i,9);M11[i]=gm(i,11);M13[i]=gm(i,13);M14[i]=gm(i,14)}
function expandKey(key){const rk=new Uint8Array(240);rk.set(key);let rc=1;for(let i=8;i<60;i++){let t=rk.slice(4*(i-1),4*i);if(i%8===0){t=Uint8Array.of(SB[t[1]]^rc,SB[t[2]],SB[t[3]],SB[t[0]]);rc=gm(rc,2)}else if(i%8===4)t=t.map(b=>SB[b]);for(let j=0;j<4;j++)rk[4*i+j]=rk[4*(i-8)+j]^t[j]}return rk}
export function aesDecrypt(data,key,rounds=1){if(key.length!==32)throw new Error('AES key ต้องยาว 32 ไบต์');const rk=expandKey(key),out=new Uint8Array(data),n=out.length&~15,s=new Uint8Array(16),t=new Uint8Array(16);
for(let r=0;r<rounds;r++)for(let o=0;o<n;o+=16){for(let i=0;i<16;i++)s[i]=out[o+i]^rk[224+i];
for(let rd=13;rd>=0;rd--){for(let c=0;c<4;c++)for(let r2=0;r2<4;r2++)t[4*((c+r2)%4)+r2]=s[4*c+r2];
for(let i=0;i<16;i++)s[i]=ISB[t[i]]^rk[16*rd+i];
if(rd>0)for(let c=0;c<4;c++){const a=s[4*c],b=s[4*c+1],d=s[4*c+2],e=s[4*c+3];s[4*c]=M14[a]^M11[b]^M13[d]^M9[e];s[4*c+1]=M9[a]^M14[b]^M11[d]^M13[e];s[4*c+2]=M13[a]^M9[b]^M14[d]^M11[e];s[4*c+3]=M11[a]^M13[b]^M9[d]^M14[e]}}
out.set(s,o)}return out}
// Pure-JS inflate (fallback for browsers without DecompressionStream('deflate-raw'); needs the exact output size)
export function inflateJS(src,outSize){const dest=new Uint8Array(outSize),T=()=>({t:new Uint16Array(16),r:new Uint16Array(288)});
 const lt=T(),dt=T(),ct=T(),flt=T(),fdt=T(),lens=new Uint8Array(320),offs=new Uint16Array(16),lb=new Uint8Array(30),lbase=new Uint16Array(30),db=new Uint8Array(30),dbase=new Uint16Array(30);
 const bb=(bits,base,delta,first)=>{let i,sum;for(i=0;i<delta;++i)bits[i]=0;for(i=0;i<30-delta;++i)bits[i+delta]=i/delta|0;for(sum=first,i=0;i<30;++i){base[i]=sum;sum+=1<<bits[i]}};
 bb(lb,lbase,4,3);bb(db,dbase,2,1);lb[28]=0;lbase[28]=258;
 for(let i=0;i<7;++i)flt.t[i]=0;flt.t[7]=24;flt.t[8]=152;flt.t[9]=112;for(let i=0;i<24;++i)flt.r[i]=256+i;for(let i=0;i<144;++i)flt.r[24+i]=i;for(let i=0;i<8;++i)flt.r[168+i]=280+i;for(let i=0;i<112;++i)flt.r[176+i]=144+i;for(let i=0;i<5;++i)fdt.t[i]=0;fdt.t[5]=32;for(let i=0;i<32;++i)fdt.r[i]=i;
 const build=(t,L,off,num)=>{let i,sum;for(i=0;i<16;++i)t.t[i]=0;for(i=0;i<num;++i)t.t[L[off+i]]++;t.t[0]=0;for(sum=0,i=0;i<16;++i){offs[i]=sum;sum+=t.t[i]}for(i=0;i<num;++i)if(L[off+i])t.r[offs[L[off+i]]++]=i};
 let si=0,tag=0,bc=0,dl=0;
 const getbit=()=>{if(!bc--){tag=src[si++];bc=7}const b=tag&1;tag>>>=1;return b};
 const bits=(n,base)=>{if(!n)return base;while(bc<24){tag|=src[si++]<<bc;bc+=8}const v=tag&(0xffff>>>(16-n));tag>>>=n;bc-=n;return v+base};
 const sym=t=>{while(bc<24){tag|=src[si++]<<bc;bc+=8}let sum=0,cur=0,len=0,tg=tag;do{cur=2*cur+(tg&1);tg>>>=1;++len;sum+=t.t[len];cur-=t.t[len]}while(cur>=0);tag>>>=len;bc-=len;return t.r[sum+cur]};
 const ci=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
 const trees=()=>{const hlit=bits(5,257),hdist=bits(5,1),hclen=bits(4,4);let i,num,len;for(i=0;i<19;++i)lens[i]=0;for(i=0;i<hclen;++i)lens[ci[i]]=bits(3,0);build(ct,lens,0,19);
  for(num=0;num<hlit+hdist;){const s=sym(ct);if(s===16){const p=lens[num-1];for(len=bits(2,3);len;--len)lens[num++]=p}else if(s===17){for(len=bits(3,3);len;--len)lens[num++]=0}else if(s===18){for(len=bits(7,11);len;--len)lens[num++]=0}else lens[num++]=s}
  build(lt,lens,0,hlit);build(dt,lens,hlit,hdist)};
 const block=(l,d)=>{for(;;){let s=sym(l);if(s===256)return;if(s<256)dest[dl++]=s;else{s-=257;const len=bits(lb[s],lbase[s]),di=sym(d),off=dl-bits(db[di],dbase[di]);for(let i=off;i<off+len;++i)dest[dl++]=dest[i]}}};
 let fin;do{fin=getbit();const type=bits(2,0);
  if(type===0){while(bc>8){si--;bc-=8}const len=src[si]|src[si+1]<<8;si+=4;for(let i=0;i<len;++i)dest[dl++]=src[si++];bc=0;tag=0}
  else if(type===1)block(flt,fdt);else if(type===2){trees();block(lt,dt)}else throw new Error('inflate: block ผิดรูปแบบ')}while(!fin);
 if(dl!==outSize)throw new Error(`inflate: ขนาดไม่ตรง ${dl} ≠ ${outSize}`);return dest}
export async function inflateRaw(u8,outSize){try{if(typeof DecompressionStream!=='function')throw 0;const st=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(st).arrayBuffer())}catch{if(!outSize)throw new Error('เบราว์เซอร์ไม่รองรับการคลายบีบอัด');return inflateJS(u8,outSize)}}
export const slice=(rd,off,len)=>({size:len,read:(o,l)=>rd.read(off+o,Math.min(l,len-o))});
export const fromBytes=u8=>({size:u8.length,read:async(o,l)=>u8.subarray(o,o+l)});
export const fromFile=f=>({size:f.size,read:async(o,l)=>new Uint8Array(await f.slice(o,o+l).arrayBuffer())});
const u24=(b,o)=>b[o]|b[o+1]<<8|b[o+2]<<16, u32=(b,o)=>(b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0, u16=(b,o)=>b[o]|b[o+1]<<8;
const cstr=(b,o)=>{let e=o;while(e<b.length&&b[e])e++;return new TextDecoder().decode(b.subarray(o,e))};
const isRsc=b=>b.length>=16&&u32(b,0)===0x37435352;
export async function openRpf(rd,{key}={}){
 const h=await rd.read(0,16);if(h.length<16||u32(h,0)!==0x52504637)throw new Error('ไม่ใช่ไฟล์ RPF7 (magic ไม่ตรง)');
 const count=u32(h,4),namesLen=u32(h,8),enc=u32(h,12);
 if(enc===ENC.NG)throw new Error('RPF นี้ใช้เข้ารหัส NG — เวอร์ชันนี้ยังไม่รองรับ');
 if(enc!==ENC.OPEN&&enc!==ENC.NONE&&enc!==ENC.AES)throw new Error('ไม่รู้จักชนิดการเข้ารหัส 0x'+enc.toString(16));
 if(enc===ENC.AES&&!key)throw new Error('RPF นี้เข้ารหัส AES — ต้องนำเข้า AES key (32 ไบต์) ก่อน');
 if(16+count*16+namesLen>rd.size||count>200000)throw new Error('ส่วนหัว RPF ไม่สมเหตุสมผล (ไฟล์เสียหรือ key ผิด)');
 let toc=await rd.read(16,count*16+namesLen);if(enc===ENC.AES)toc=aesDecrypt(toc,key,16);
 const names=toc.subarray(count*16),E=i=>toc.subarray(i*16,i*16+16);const list=[];
 const walk=(idx,prefix,depth)=>{if(depth>32)return;const e=E(idx);const n=u32(e,12),first=u32(e,8);for(let i=first;i<first+n&&i<count;i++){const x=E(i),p4=u32(x,4);
  if(p4===0x7FFFFF00){const name=cstr(names,u32(x,0));list.push({kind:'dir',name,path:prefix+name+'/',index:i});walk(i,prefix+name+'/',depth+1)}
  else{const name=cstr(names,u16(x,0)),res=(p4&0x80000000)!==0;let size=u24(x,2),off=u24(x,5);
   if(res)off&=0x7FFFFF;list.push({kind:res?'res':'bin',name,path:prefix+name,index:i,size,offset:off*512,usize:res?0:u32(x,8),enc:res?0:u32(x,12),sysFlags:res?u32(x,8):0,gfxFlags:res?u32(x,12):0})}}};
 if(count>0)walk(0,'',0);
 const api={encryption:enc,entries:list,files:list.filter(e=>e.kind!=='dir'),
  async extract(e){let size=e.size;
   if(e.kind==='res'&&size===0xFFFFFF){const b=await rd.read(e.offset,16);size=b[7]|b[14]<<8|b[5]<<16|(b[2]<<24>>>0)}
   if(e.kind==='bin'){const stored=size||e.usize;let raw=await rd.read(e.offset,stored);if(e.enc&&enc===ENC.AES)raw=aesDecrypt(raw,key,16);return size?await inflateRaw(raw,e.usize):raw}
   let raw=await rd.read(e.offset,size);if(enc===ENC.AES&&!isRsc(raw))raw=aesDecrypt(raw,key,16);return raw}, // resource: RSC7 header + deflate, = standalone .ydr/.yft file
  async rawItem(e){let size=e.size;if(e.kind==='res'&&size===0xFFFFFF){const b=await rd.read(e.offset,16);size=b[7]|b[14]<<8|b[5]<<16|(b[2]<<24>>>0)}
   if(e.kind==='bin'){let raw=await rd.read(e.offset,size||e.usize);if(e.enc&&enc===ENC.AES)raw=aesDecrypt(raw,key,16);return{path:e.path,kind:'bin',stored:raw,size,usize:e.usize}}
   let raw=await rd.read(e.offset,size);if(enc===ENC.AES&&!isRsc(raw))raw=aesDecrypt(raw,key,16);return{path:e.path,kind:'res',stored:raw,size:raw.length,sysFlags:e.sysFlags,gfxFlags:e.gfxFlags}},
  async openNested(e){if(e.kind==='bin'&&!e.size&&!(e.enc&&enc===ENC.AES))return openRpf(slice(rd,e.offset,e.usize),{key});return openRpf(fromBytes(await api.extract(e)),{key})}};
 return api}
// RSC7 flags -> page-based size (system = virtual, graphics = physical)
export function flagsSize(f){const ss=f&15,t=((f>>27)&1)+(((f>>26)&1)<<1)+(((f>>25)&1)<<2)+(((f>>24)&1)<<3)+(((f>>17)&0x7F)<<4)+(((f>>11)&0x3F)<<5)+(((f>>7)&15)<<6)+(((f>>5)&3)<<7)+(((f>>4)&1)<<8);return(0x200<<ss)*t}
export async function readResource(bytes){if(!isRsc(bytes))throw new Error('ไม่ใช่ RSC7');const version=u32(bytes,4),sys=u32(bytes,8),gfx=u32(bytes,12),data=await inflateRaw(bytes.subarray(16),flagsSize(sys)+flagsSize(gfx));
 return{version,sysFlags:sys,gfxFlags:gfx,systemSize:flagsSize(sys),graphicsSize:flagsSize(gfx),data,system:data.subarray(0,flagsSize(sys)),graphics:data.subarray(flagsSize(sys))}}
// Diagnose a file that is not a plain RPF7: identify the format and look for an RPF7 header at an offset (wrapper)
export async function sniff(rd){const head=await rd.read(0,Math.min(rd.size,65536));const hex=[...head.subarray(0,32)].map(b=>b.toString(16).padStart(2,'0')).join(' ');
 const ascii=[...head.subarray(0,8)].map(b=>b>=32&&b<127?String.fromCharCode(b):'.').join('');const m=u32(head,0);let kind='ไม่รู้จัก';
 const sig={0x52504637:'RPF7 (GTA V)',0x52504638:'RPF8 (RDR2)',0x52504630:'RPF0',0x52504632:'RPF2',0x52504633:'RPF3 (GTA IV)',0x52504634:'RPF4',0x52504636:'RPF6 (RDR1/Max Payne 3)',0x04034B50:'ZIP',0x37435352:'RSC7 resource (ไฟล์ .yft/.ydr เดี่ยว ไม่ใช่ RPF)'};
 if(sig[m])kind=sig[m];else if(head[0]===0x1f&&head[1]===0x8b)kind='GZIP';else if(head[0]===0x37&&head[1]===0x7a)kind='7-Zip';else if(head.every(b=>b===0))kind='ข้อมูลเป็นศูนย์ทั้งหมด (ไฟล์อาจยังโหลดจาก iCloud ไม่ครบ)';
 let rpf7At=-1;for(let i=1;i+4<=head.length;i++)if(u32(head,i)===0x52504637){rpf7At=i;break}
 return{size:rd.size,hex,ascii,kind,rpf7At}}
export const shifted=(rd,off)=>({size:rd.size-off,read:(o,l)=>rd.read(o+off,l)});

// ---- RPF7 writer (unencrypted output). items: [{path,kind:'bin'|'res',stored,size,usize,sysFlags,gfxFlags}] ----
export function buildRpf(items,{encryption=ENC.OPEN}={}){
 const root={name:'',kids:[]};
 for(const it of items){let n=root;const parts=it.path.split('/');for(let i=0;i<parts.length-1;i++){let d=n.kids.find(k=>k.kids&&k.name===parts[i]);if(!d){d={name:parts[i],kids:[]};n.kids.push(d)}n=d}n.kids.push({name:parts[parts.length-1],item:it})}
 const cmp=(a,b)=>a.name.toLowerCase()<b.name.toLowerCase()?-1:a.name.toLowerCase()>b.name.toLowerCase()?1:0;
 const entries=[root],q=[root];root.index=0;
 while(q.length){const d=q.shift();d.kids.sort(cmp);d.first=entries.length;for(const k of d.kids){k.index=entries.length;entries.push(k);if(k.kids)q.push(k)}}
 const enc=new TextEncoder();let nameBytes=[],nameLen=0;for(const e of entries){e.nameOff=nameLen;const b=enc.encode(e.name);nameBytes.push(b);nameLen+=b.length+1}
 const namesLen=(nameLen+15)&~15,tocEnd=16+entries.length*16+namesLen;let cur=Math.ceil(tocEnd/512)*512;
 for(const e of entries)if(e.item){e.off=cur;if(e.item.kind==='res'&&e.item.stored.length>0xFFFFFE)throw new Error('resource ใหญ่เกิน 16 MB ยังไม่รองรับการเขียน: '+e.item.path);cur+=Math.ceil(e.item.stored.length/512)*512}
 const out=new Uint8Array(cur),dv=new DataView(out.buffer);
 dv.setUint32(0,0x52504637,true);dv.setUint32(4,entries.length,true);dv.setUint32(8,namesLen,true);dv.setUint32(12,encryption,true);
 let no=16+entries.length*16;for(const b of nameBytes){out.set(b,no);no+=b.length+1}
 const w24=(o,v)=>{out[o]=v&255;out[o+1]=(v>>8)&255;out[o+2]=(v>>16)&255};
 entries.forEach((e,i)=>{const o=16+i*16;
  if(e.kids){dv.setUint32(o,e.nameOff,true);dv.setUint32(o+4,0x7FFFFF00,true);dv.setUint32(o+8,e.first,true);dv.setUint32(o+12,e.kids.length,true)}
  else{const it=e.item;dv.setUint16(o,e.nameOff,true);w24(o+2,it.size);if(it.kind==='res'){w24(o+5,(e.off/512)|0x800000);dv.setUint32(o+8,it.sysFlags>>>0,true);dv.setUint32(o+12,it.gfxFlags>>>0,true)}
   else{w24(o+5,e.off/512);dv.setUint32(o+8,it.usize,true);dv.setUint32(o+12,0,true)}out.set(it.stored,e.off)}});
 return out}
const asItem=(path,b)=>isRsc(b)?{path,kind:'res',stored:b,size:b.length,sysFlags:u32(b,8),gfxFlags:u32(b,12)}:{path,kind:'bin',stored:b,size:0,usize:b.length};
// edits: Map  'x64/vehicles.rpf>wave125s_mds.yft' -> Uint8Array (replacement file). Nested archives are rebuilt recursively.
export async function exportArchive(arc,edits=new Map(),prefix=''){const items=[],keys=[...edits.keys()];
 for(const e of arc.files){const key=prefix+e.path;
  if(keys.some(k=>k.startsWith(key+'>'))){const bytes=await exportArchive(await arc.openNested(e),edits,key+'>');items.push({path:e.path,kind:'bin',stored:bytes,size:0,usize:bytes.length})}
  else if(edits.has(key)){const v=edits.get(key);if(v===null)continue;items.push(asItem(e.path,v))}else items.push(await arc.rawItem(e))}
 for(const k of keys)if(k.startsWith(prefix)&&!k.slice(prefix.length).includes('>')&&edits.get(k)!==null&&!arc.files.some(f=>prefix+f.path===k))items.push(asItem(k.slice(prefix.length),edits.get(k)));
 return buildRpf(items,{encryption:arc.encryption===ENC.NONE?ENC.NONE:ENC.OPEN})}
// ---- deflate (raw) compressor: native CompressionStream when available, else pure-JS LZ77 + dynamic Huffman ----
const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const LSYM=new Uint8Array(259),DSYM=new Uint8Array(32769);for(let s=0;s<29;s++)for(let l=LB[s];l<=(s<28?LB[s+1]-1:258);l++)LSYM[l]=s;LSYM[258]=28;for(let s=0;s<30;s++)for(let d=DB[s];d<=(s<29?DB[s+1]-1:32768);d++)DSYM[d]=s;
function huffLens(freq,maxBits){const n=freq.length,lens=new Uint8Array(n),syms=[];for(let i=0;i<n;i++)if(freq[i])syms.push(i);const m=syms.length;if(!m)return lens;if(m===1){lens[syms[0]]=1;return lens}
 syms.sort((a,b)=>freq[a]-freq[b]||a-b);const w=new Float64Array(2*m),par=new Int32Array(2*m);for(let i=0;i<m;i++)w[i]=freq[syms[i]];let a=0,b=m,nx=m;const take=()=>(a<m&&(b>=nx||w[a]<=w[b]))?a++:b++;
 for(let k=0;k<m-1;k++){const x=take(),y=take();w[nx]=w[x]+w[y];par[x]=nx;par[y]=nx;nx++}
 const dep=new Int32Array(2*m);for(let i=2*m-3;i>=0;i--)dep[i]=dep[par[i]]+1;let mx=0;for(let i=0;i<m;i++){lens[syms[i]]=dep[i];if(dep[i]>mx)mx=dep[i]}
 if(mx>maxBits){const cnt=new Int32Array(maxBits+1);for(let i=0;i<m;i++)cnt[Math.min(dep[i],maxBits)]++;let tot=0;for(let i=1;i<=maxBits;i++)tot+=cnt[i]<<(maxBits-i);
  while(tot>(1<<maxBits)){cnt[maxBits]--;for(let i=maxBits-1;i>0;i--)if(cnt[i]){cnt[i]--;cnt[i+1]+=2;break}tot--}
  let idx=m-1;for(let l=1;l<=maxBits;l++)for(let c=cnt[l];c>0;c--)lens[syms[idx--]]=l}return lens}
function huffCodes(lens){const bl=new Uint16Array(16),nx=new Uint16Array(16);for(const l of lens)if(l)bl[l]++;let c=0;for(let b=1;b<=15;b++){c=(c+bl[b-1])<<1;nx[b]=c}
 const cs=new Uint16Array(lens.length);for(let i=0;i<lens.length;i++){const l=lens[i];if(l){let v=nx[l]++,r=0;for(let k=0;k<l;k++)r=(r<<1)|((v>>k)&1);cs[i]=r}}return cs}
export function deflateJS(src,chain=16){const n=src.length;let out=new Uint8Array(Math.max(4096,n>>1)),op=0,bb=0,bc=0;
 const put=(v,nb)=>{bb|=v<<bc;bc+=nb;while(bc>=8){if(op>=out.length){const t=new Uint8Array(out.length*2);t.set(out);out=t}out[op++]=bb&255;bb>>>=8;bc-=8}};
 const BLK=1<<16,tk=new Uint32Array(BLK);let nt=0;
 const flush=fin=>{const lf=new Uint32Array(286),df=new Uint32Array(30);lf[256]=1;for(let i=0;i<nt;i++){const t=tk[i],l=t>>>16;if(l){lf[257+LSYM[l]]++;df[DSYM[t&0xFFFF]]++}else lf[t]++}if(!df.some(x=>x))df[0]=1;
  const ll=huffLens(lf,15),dl=huffLens(df,15);let hl=286;while(hl>257&&!ll[hl-1])hl--;let hd=30;while(hd>1&&!dl[hd-1])hd--;
  const all=[...ll.subarray(0,hl),...dl.subarray(0,hd)],rl=[];for(let i=0;i<all.length;){const v=all[i];let r=1;while(i+r<all.length&&all[i+r]===v)r++;
   if(v===0&&r>=3){let k=Math.min(r,138);if(k>=11)rl.push([18,k-11]);else rl.push([17,k-3]);i+=k}else if(v!==0&&r>=4){rl.push([v,0]);let k=Math.min(r-1,6);rl.push([16,k-3]);i+=1+k}else{rl.push([v,0]);i++}}
  const cf=new Uint32Array(19);for(const [s] of rl)cf[s]++;const cl=huffLens(cf,7),cc=huffCodes(cl),ord=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];let hc=19;while(hc>4&&!cl[ord[hc-1]])hc--;
  put(fin?1:0,1);put(2,2);put(hl-257,5);put(hd-1,5);put(hc-4,4);for(let i=0;i<hc;i++)put(cl[ord[i]],3);
  for(const [s,x] of rl){put(cc[s],cl[s]);if(s===16)put(x,2);else if(s===17)put(x,3);else if(s===18)put(x,7)}
  const lc=huffCodes(ll),dc=huffCodes(dl);
  for(let i=0;i<nt;i++){const t=tk[i],l=t>>>16;if(!l)put(lc[t],ll[t]);else{const ls=LSYM[l],d=t&0xFFFF,ds=DSYM[d];put(lc[257+ls],ll[257+ls]);if(LX[ls])put(l-LB[ls],LX[ls]);put(dc[ds],dl[ds]);if(DX[ds])put(d-DB[ds],DX[ds])}}
  put(lc[256],ll[256]);nt=0};
 const HS=1<<15,head=new Int32Array(HS).fill(-1),prev=new Int32Array(32768),hash=i=>((src[i]<<10)^(src[i+1]<<5)^src[i+2])&(HS-1);let i=0;
 while(i<n){let bl=0,bd=0;if(i+2<n){const h=hash(i),lim=Math.min(258,n-i);let c=head[h],ch=chain;
   while(c>=0&&i-c<=32768&&ch--){if(src[c+bl]===src[i+bl]){let l=0;while(l<lim&&src[c+l]===src[i+l])l++;if(l>bl){bl=l;bd=i-c;if(l===lim)break}}c=prev[c&32767]}
   prev[i&32767]=head[h];head[h]=i}
  if(bl>=3){tk[nt++]=(bl<<16)|bd;for(let k=1;k<bl;k++){const p=i+k;if(p+2<n){const h=hash(p);prev[p&32767]=head[h];head[h]=p}}i+=bl}else{tk[nt++]=src[i];i++}
  if(nt===BLK)flush(false)}
 if(n===0){put(1,1);put(1,2);put(0,7)}else flush(true);if(bc>0)put(0,8-bc);return out.slice(0,op)}
export async function deflateRaw(u8){try{if(typeof CompressionStream!=='function')throw 0;const st=new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'));return new Uint8Array(await new Response(st).arrayBuffer())}catch{return deflateJS(u8)}}
