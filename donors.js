// Donor ("รถฐาน") registry: the built-in bike donor plus any dlc.rpf the user adds once (kept in this browser's IndexedDB, so it never has to be picked again)
const DB='momday-donors',ST='donors';
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(ST,{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(mode,fn)=>{const db=await open();return new Promise((ok,no)=>{const t=db.transaction(ST,mode),r=fn(t.objectStore(ST));t.oncomplete=()=>ok(r.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})};
export const BUILTIN=[{id:'builtin:wave125s',name:'Honda Wave 125S (มอเตอร์ไซค์ เกียร์)',kind:'bike',url:'./donor/bike_wave.rpf',key:'x64/vehicles.rpf>donorbike.yft'},
 {id:'builtin:giorno125',name:'Honda Giorno 125 (สกูตเตอร์ออโต้)',kind:'bike',url:'./donor/scooter_giorno.rpf',key:'x64/vehicles.rpf>donorscooter.yft'}];
export const listUserDonors=()=>tx('readonly',s=>s.getAll()).catch(()=>[]);
export const saveUserDonor=rec=>tx('readwrite',s=>s.put(rec));
export const removeUserDonor=id=>tx('readwrite',s=>s.delete(id));
export const allDonors=async()=>[...BUILTIN,...(await listUserDonors())];
// the main (not _hi, not parts) vehicle .yft inside a donor project: "x64/vehicles.rpf>name.yft"
export async function findMainYft(p){const out=[];const add=(prefix,files)=>{for(const f of files){const n=f.path.split(/[>\/]/).pop();if(/\.yft$/i.test(n)&&!/(_hi|_lod|_dam|_mods?|_extra|_wheel)\.yft$/i.test(n))out.push({key:prefix+f.path.split('>').pop(),size:f.size||0})}};
 add('',p.root.files);for(const e of p.root.files)if(/\.rpf$/i.test(e.path)){try{const a=await p.archiveOf(e.path);add(e.path+'>',a.files)}catch{}}
 out.sort((a,b)=>b.size-a.size);return out[0]?.key||null}
