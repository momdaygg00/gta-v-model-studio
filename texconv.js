/* Momday — picture / texture helpers */
import {mipChain,encodeLevels,hasAlpha} from './paint.js';
import {mipCount,BS,bgraLevels} from './ytdwrite.js';
export const MAXDIM=1024; // game textures are capped here (a phone has to stream them)
// picture RGBA -> game texture {name,width,height,format,levels}: downscaled to MAXDIM, DXT1 (DXT5 when it has transparency), full mip chain
export function rgbaToTexture(name,rgba,w,h,{maxDim=MAXDIM}={}){let cw=w,ch=h,data=rgba;
 while(Math.max(cw,ch)>maxDim){const s=mipChain(data,cw,ch,2)[1];data=s.rgba;cw=s.w;ch=s.h}
 const format=hasAlpha(data)?'dxt5':'dxt1';return{name,width:cw,height:ch,format,levels:encodeLevels(data,cw,ch,format,mipCount(cw,ch))}}
// drop the biggest mip levels until the texture fits `maxBytes` (exact: the smaller levels are already in the chain)
export const texBytes=t=>t.levels.reduce((a,l)=>a+l.length,0);
export function shrinkTexture(t,{maxDim=MAXDIM,maxBytes=Infinity}={}){let x=t;while(x.levels.length>1&&(Math.max(x.width,x.height)>maxDim||Math.ceil(texBytes(x)/4096)*4096>maxBytes))x={...x,width:Math.max(1,x.width>>1),height:Math.max(1,x.height>>1),levels:x.levels.slice(1)};return x}
// bilinear resize of RGBA (used to make a picture fit the texture it replaces)
export function resizeRgba(rgba,w,h,nw,nh){if(w===nw&&h===nh)return rgba;const out=new Uint8Array(nw*nh*4);
 for(let y=0;y<nh;y++){const fy=Math.max(0,(y+.5)*h/nh-.5),y0=Math.floor(fy),y1=Math.min(h-1,y0+1),ay=fy-y0;for(let x=0;x<nw;x++){const fx=Math.max(0,(x+.5)*w/nw-.5),x0=Math.floor(fx),x1=Math.min(w-1,x0+1),ax=fx-x0;
  for(let c=0;c<4;c++){const v=(rgba[4*(y0*w+x0)+c]*(1-ax)+rgba[4*(y0*w+x1)+c]*ax)*(1-ay)+(rgba[4*(y1*w+x0)+c]*(1-ax)+rgba[4*(y1*w+x1)+c]*ax)*ay;out[4*(y*nw+x)+c]=Math.round(v)}}}return out}

// ---- best-fit: the sharpest version of a picture that fits a texture slot of `capacity` bytes ----
// order of preference: highest resolution first (never above maxDim); at the same resolution uncompressed BGRA when it fits (no block artefacts), else DXT1 / DXT5 (alpha)
const al4k=n=>Math.ceil(n/4096)*4096;
const chainBytes=(fmt,w,h,lv)=>{let t=0;for(let l=0;l<lv;l++){const lw=Math.max(1,w>>l),lh=Math.max(1,h>>l);t+=fmt==='bgra'?lw*lh*4:Math.max(1,(lw+3)>>2)*Math.max(1,(lh+3)>>2)*BS[fmt]}return t};
export const dxtBytes=(w,h,alpha)=>chainBytes(alpha?'dxt5':'dxt1',w,h,mipCount(w,h));
// a picture waiting for its slot (the slot decides the final size / format): {lazy,src,alpha,width,height,levels:[{length}]} — length = DXT estimate used to pick the slot
export function lazyTex(name,rgba,w,h,{maxDim=2048}={}){let cw=w,ch=h;while(Math.max(cw,ch)>maxDim){cw=Math.max(1,cw>>1);ch=Math.max(1,ch>>1)}const alpha=hasAlpha(rgba);
 return{name,lazy:true,src:{rgba,w,h},alpha,width:cw,height:ch,levels:[{length:dxtBytes(cw,ch,alpha)}],format:alpha?'dxt5':'dxt1'}}
export function shrinkLazy(t){const w=Math.max(1,t.width>>1),h=Math.max(1,t.height>>1);return{...t,width:w,height:h,levels:[{length:dxtBytes(w,h,t.alpha)}]}}
export function bestFitTexture(name,rgba,w,h,capacity,{maxDim=2048,allowBgra=true}={}){let cw=w,ch=h,data=rgba;
 while(Math.max(cw,ch)>maxDim){const s=mipChain(data,cw,ch,2)[1];data=s.rgba;cw=s.w;ch=s.h}
 const alpha=hasAlpha(data),fmt=alpha?'dxt5':'dxt1';
 for(;;){const lv=mipCount(cw,ch);
  if(allowBgra&&al4k(chainBytes('bgra',cw,ch,lv))<=capacity)return{name,width:cw,height:ch,format:'bgra',levels:bgraLevels(data,cw,ch,lv)};
  if(al4k(chainBytes(fmt,cw,ch,lv))<=capacity||Math.max(cw,ch)<=4)return{name,width:cw,height:ch,format:fmt,levels:encodeLevels(data,cw,ch,fmt,lv)};
  const s=mipChain(data,cw,ch,2)[1];data=s.rgba;cw=s.w;ch=s.h}}
