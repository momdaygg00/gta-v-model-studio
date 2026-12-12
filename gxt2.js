/* Momday — GTA V .gxt2 text tables (the in-game names): "2TXG", count, count x {hash, offset}, "2TXG", file size, UTF-8 strings */
import {joaat} from './yft.js';
const MAGIC=[0x32,0x54,0x58,0x47];
export function parseGxt2(u){if(!u||u.length<16||MAGIC.some((m,i)=>u[i]!==m))return null;const dv=new DataView(u.buffer,u.byteOffset,u.length),n=dv.getUint32(4,true),out=[];
 for(let i=0;i<n;i++){const h=dv.getUint32(8+8*i,true),off=dv.getUint32(12+8*i,true);if(off>=u.length)return null;let e=off;while(e<u.length&&u[e])e++;out.push([h>>>0,new TextDecoder().decode(u.subarray(off,e))])}return out}
export function buildGxt2(entries){const enc=new TextEncoder(),uniq=new Map();for(const [h,t] of entries)uniq.set(h>>>0,t);const list=[...uniq].sort((a,b)=>a[0]-b[0]),n=list.length,strs=list.map(([,t])=>enc.encode(t)),head=8+8*n+8;
 let size=head;for(const s of strs)size+=s.length+1;const out=new Uint8Array(size),dv=new DataView(out.buffer);out.set(MAGIC,0);dv.setUint32(4,n,true);let off=head;
 list.forEach(([h],i)=>{dv.setUint32(8+8*i,h,true);dv.setUint32(12+8*i,off,true);off+=strs[i].length+1});out.set(MAGIC,8+8*n);dv.setUint32(12+8*n,size,true);off=head;for(const s of strs){out.set(s,off);off+=s.length+1}return out}
// add (or replace) the label the game looks up for <gameName>: the hash of the model name -> the name shown in game
export function withVehicleName(u,modelName,displayName){const ents=parseGxt2(u)||[];ents.push([joaat(String(modelName).toLowerCase()),String(displayName).trim()||String(modelName)]);return buildGxt2(ents)}
