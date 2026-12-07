/* Momday — © 2026 Momday. สงวนลิขสิทธิ์ / All rights reserved.
   ออกแบบโดย Momday • พัฒนาโค้ดร่วมกับ Claude (Anthropic)
   ห้ามคัดลอก ดัดแปลง หรือเผยแพร่ซ้ำโดยไม่ได้รับอนุญาตเป็นลายลักษณ์อักษรจาก Momday */
// GTA V (legacy) texture dictionary (.ytd, RSC7 v13). Layout verified on a real file (51 textures). Level 0 only.
const FMT={0x15:'bgra',0x1c:'a8',0x31545844:'dxt1',0x33545844:'dxt3',0x35545844:'dxt5'};
export function parseYtd(res,base=0){const d=res.data,dv=new DataView(d.buffer,d.byteOffset,d.byteLength),sysSize=res.systemSize;
 const u16=o=>dv.getUint16(o,true),u32=o=>dv.getUint32(o,true);
 const ptr=o=>{if(o<0||o+8>d.length)return -1;const lo=u32(o),hi=u32(o+4);if(hi||!lo)return -1;const s=lo>>>28,off=lo&0x0FFFFFFF,p=s===5?off:s===6?sysSize+off:-1;return p>=0&&p<d.length?p:-1};
 const cstr=o=>{let e=o;while(d[e]&&e-o<128)e++;return new TextDecoder().decode(d.subarray(o,e))};
 const arr=ptr(base+0x30),cnt=u16(base+0x38);if(arr<0||cnt>4096)throw new Error('ไม่ใช่ .ytd (โครงสร้างไม่ตรง)');const textures=new Map();
 for(let i=0;i<cnt;i++){const tp=ptr(arr+8*i);if(tp<0)continue;const nm=ptr(tp+0x28);if(nm<0)continue;const name=cstr(nm),f=u32(tp+0x58);
  textures.set(name.toLowerCase(),{name,width:u16(tp+0x50),height:u16(tp+0x52),format:FMT[f]||'0x'+f.toString(16),levels:d[tp+0x5D],data:ptr(tp+0x70)})}
 return{textures,decode:name=>decodeTexture(d,textures.get(String(name).toLowerCase()))}}
const e5=v=>(v*255/31+.5)|0,e6=v=>(v*255/63+.5)|0;
export function decodeTexture(d,t){if(!t||t.data<0)return null;const w=t.width,h=t.height;if(!w||!h||w>8192||h>8192)return null;const rgba=new Uint8Array(w*h*4);let o=t.data;
 if(t.format==='bgra'){if(o+w*h*4>d.length)return null;for(let i=0;i<w*h;i++){rgba[4*i]=d[o+4*i+2];rgba[4*i+1]=d[o+4*i+1];rgba[4*i+2]=d[o+4*i];rgba[4*i+3]=d[o+4*i+3]}return{width:w,height:h,rgba}}
 if(t.format==='a8'){if(o+w*h>d.length)return null;for(let i=0;i<w*h;i++){const v=d[o+i];rgba[4*i]=rgba[4*i+1]=rgba[4*i+2]=v;rgba[4*i+3]=255}return{width:w,height:h,rgba}}
 const kind=t.format;if(kind!=='dxt1'&&kind!=='dxt3'&&kind!=='dxt5')return null;const bw=(w+3)>>2,bh=(h+3)>>2,bs=kind==='dxt1'?8:16;if(o+bw*bh*bs>d.length)return null;const col=new Uint8Array(16),al=new Uint8Array(16);
 for(let by=0;by<bh;by++)for(let bx=0;bx<bw;bx++){const b=o+(by*bw+bx)*bs,c=b+(bs===8?0:8);
  if(kind==='dxt3'){for(let i=0;i<8;i++){al[2*i]=(d[b+i]&15)*17;al[2*i+1]=(d[b+i]>>4)*17}}
  else if(kind==='dxt5'){const a0=d[b],a1=d[b+1],lut=[a0,a1];if(a0>a1)for(let i=1;i<7;i++)lut.push(((7-i)*a0+i*a1)/7|0);else{for(let i=1;i<5;i++)lut.push(((5-i)*a0+i*a1)/5|0);lut.push(0,255)}
   let lo=d[b+2]|d[b+3]<<8|d[b+4]<<16,hi=d[b+5]|d[b+6]<<8|d[b+7]<<16;for(let i=0;i<8;i++)al[i]=lut[(lo>>(3*i))&7];for(let i=0;i<8;i++)al[8+i]=lut[(hi>>(3*i))&7]}
  const c0=d[c]|d[c+1]<<8,c1=d[c+2]|d[c+3]<<8,p=[[e5(c0>>11),e6((c0>>5)&63),e5(c0&31)],[e5(c1>>11),e6((c1>>5)&63),e5(c1&31)]];
  if(c0>c1||kind!=='dxt1'){p.push(p[0].map((v,i)=>((2*v+p[1][i])/3)|0),p[0].map((v,i)=>((v+2*p[1][i])/3)|0))}else{p.push(p[0].map((v,i)=>((v+p[1][i])/2)|0),[0,0,0])}
  const bits=(d[c+4]|d[c+5]<<8|d[c+6]<<16|d[c+7]<<24)>>>0;
  for(let i=0;i<16;i++){const x=bx*4+(i&3),y=by*4+(i>>2);if(x>=w||y>=h)continue;const q=p[(bits>>>(2*i))&3],k=4*(y*w+x);rgba[k]=q[0];rgba[k+1]=q[1];rgba[k+2]=q[2];rgba[k+3]=kind==='dxt1'?255:al[i]}}
 return{width:w,height:h,rgba}}
