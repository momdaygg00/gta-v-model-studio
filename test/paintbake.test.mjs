// DLC=donor.rpf KEY=... DFF=.. TXD=.. : paint + sticker baked into the CONVERTED car's own texture (what "Save" does) keeps the .ytd structure and changes only that texture
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {Project} from '../project.js';import {readResource} from '../rpf.js';import {parseDff,parseTxd} from '../rw.js';import {parseYtd} from '../ytd.js';import {bakeYtd,fillMasked,stamp} from '../paint.js';import {prepareSa,convertToYft,buildSaYtd} from '../sa2yft.js';
if(!process.env.DLC||!process.env.DFF||!process.env.TXD){console.log('skip paintbake');process.exit(0)}
const b=new Blob([readFileSync(process.env.DLC)]);b.name='dlc.rpf';const p=new Project();await p.open(b);const KEY=process.env.KEY||'x64/vehicles.rpf>wave125s_mds.yft';
const txd=parseTxd(new Uint8Array(readFileSync(process.env.TXD))),{groups}=prepareSa(parseDff(new Uint8Array(readFileSync(process.env.DFF))),txd);
const lo=await convertToYft(await p.baseBytes(KEY),groups,{maxVertices:200000}),y=await buildSaYtd(txd,lo.texNames,await p.baseBytes(KEY.replace(/\.yft$/,'.ytd')));
const before=parseYtd(await readResource(y.bytes)),name=lo.texNames.find(n=>{const d=before.decode(n);return d&&d.width>=512});assert(name,'a big texture exists');
const img={w:16,h:16,rgba:new Uint8Array(16*16*4).fill(255)};
const r=await bakeYtd(y.bytes,new Map([[name,(rgba,w,h)=>{const m=new Uint8Array(w*h);for(let yy=0;yy<h>>1;yy++)for(let x=0;x<w>>1;x++)m[yy*w+x]=1;fillMasked(rgba,m,'#00ff00');stamp(rgba,w,h,img,{u:.75,v:.75,size:.1,rot:0},null)}]]));
assert(r.report[0].changed>0,'blocks changed');const A=await readResource(y.bytes),B=await readResource(r.bytes);assert.equal(B.sysFlags,A.sysFlags);assert.equal(B.gfxFlags,A.gfxFlags);assert.equal(B.data.length,A.data.length);
const ta=parseYtd(A).decode(name),tb=parseYtd(B).decode(name),px=(t,x,yy)=>[...t.rgba.subarray(4*(yy*t.width+x),4*(yy*t.width+x)+3)];
const g=px(tb,4,4),wht=px(tb,Math.floor(tb.width*.75),Math.floor(tb.height*.75));console.log('texture',name,tb.width+'x'+tb.height,'painted px',g.join(','),'sticker px',wht.join(','),'was',px(ta,4,4).join(','));
assert(g[1]>200&&g[0]<60,'painted area is green');assert(wht.every(v=>v>200),'sticker area is white');
let other=0;for(let i=0;i<A.data.length;i++)if(A.data[i]!==B.data[i])other++;console.log('changed bytes in whole .ytd:',other);console.log('ok paintbake');
