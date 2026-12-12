/* Momday — picture / texture helpers */
import {mipChain,encodeLevels,hasAlpha} from './paint.js';
import {mipCount} from './ytdwrite.js';
export const MAXDIM=1024; // game textures are capped here (a phone has to stream them)
// picture RGBA -> game texture {name,width,height,format,levels}: downscaled to MAXDIM, DXT1 (DXT5 when it has transparency), full mip chain
export function rgbaToTexture(name,rgba,w,h,{maxDim=MAXDIM}={}){let cw=w,ch=h,data=rgba;
 while(Math.max(cw,ch)>maxDim){const s=mipChain(data,cw,ch,2)[1];data=s.rgba;cw=s.w;ch=s.h}
 const format=hasAlpha(data)?'dxt5':'dxt1';return{name,width:cw,height:ch,format,levels:encodeLevels(data,cw,ch,format,mipCount(cw,ch))}}
// drop the biggest mip levels until the texture fits `maxBytes` (exact: the smaller levels are already in the chain)
export const texBytes=t=>t.levels.reduce((a,l)=>a+l.length,0);
export function shrinkTexture(t,{maxDim=MAXDIM,maxBytes=Infinity}={}){let x=t;while(x.levels.length>1&&(Math.max(x.width,x.height)>maxDim||Math.ceil(texBytes(x)/4096)*4096>maxBytes))x={...x,width:Math.max(1,x.width>>1),height:Math.max(1,x.height>>1),levels:x.levels.slice(1)};return x}
