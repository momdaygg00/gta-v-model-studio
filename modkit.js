/* Momday — modkit helper. Edits carcols.meta as TEXT (no XML re-serialisation): the file stays byte-identical except for the inserted blocks.
   Reads carvariations.meta to find which modkit a vehicle uses, so it works for any vehicle mod, not only one model. */
const TOK=/<(\/?)Item(\s[^>]*?)?(\/?)>/g;
// index just after the </Item> that closes the <Item> starting at `start` (-1 if unbalanced)
export function itemEnd(t,start){const re=new RegExp(TOK.source,'g');re.lastIndex=start;let d=0,m;
 while((m=re.exec(t))){if(m[1]){if(--d===0)return re.lastIndex}else if(m[3]){if(d===0)return re.lastIndex}else d++}return -1}
// kits of a carcols.meta: [{name,ok,mods:[{modelName,type,start,end}]}]
export function parseKits(t){const kits=[],pos=[],re=/<kitName>([^<]*)<\/kitName>/g;let m;while((m=re.exec(t)))pos.push({name:m[1].trim(),at:m.index});
 pos.forEach((p,i)=>{const stop=i+1<pos.length?pos[i+1].at:t.length,vs=t.indexOf('<visibleMods>',p.at);
  if(vs<0||vs>=stop){kits.push({name:p.name,ok:false,mods:[]});return}
  const ve=t.indexOf('</visibleMods>',vs),mods=[],it=new RegExp('<Item(\\s[^>]*?)?(\\/?)>','g');let at=vs+13;
  while(ve>=0&&at<ve){it.lastIndex=at;const s=it.exec(t);if(!s||s.index>=ve)break;const e=s[2]?it.lastIndex:itemEnd(t,s.index);if(e<0||e>ve)break;
   const b=t.slice(s.index,e),mn=/<modelName>([^<]*)<\/modelName>/.exec(b),ty=/<type>([^<]*)<\/type>/.exec(b);
   if(mn)mods.push({modelName:mn[1].trim(),type:ty?ty[1].trim():'',start:s.index,end:e});at=e}
  kits.push({name:p.name,ok:ve>=0,mods})});return kits}
// kit names a vehicle uses, from carvariations.meta
export function variationKits(t,model){const re=/<modelName>([^<]*)<\/modelName>/g,hits=[];let m;while((m=re.exec(t)))hits.push({n:m[1].trim().toLowerCase(),at:m.index});
 const i=hits.findIndex(h=>h.n===String(model).toLowerCase());if(i<0)return[];
 const seg=t.slice(hits[i].at,i+1<hits.length?hits[i+1].at:t.length),ks=/<kits>([\s\S]*?)<\/kits>/.exec(seg);if(!ks)return[];
 return [...ks[1].matchAll(/<Item>\s*([^<]*?)\s*<\/Item>/g)].map(x=>x[1])}
// parts: [{name (file name without .yft), tmpl ('' = guess from the name)}]. Adds each as an extra option of the kit, cloned from an existing part.
export function registerParts(text,kitName,parts){const report=[],eol=text.includes('\r\n')?'\r\n':'\n';
 for(const p of parts){const kit=parseKits(text).find(k=>k.name===kitName);
  if(!kit||!kit.ok||!kit.mods.length){report.push({name:p.name,skipped:'ไม่พบอะไหล่เดิมใน modkit '+kitName+' ให้ใช้เป็นแบบ'});continue}
  if(kit.mods.some(m=>m.modelName.toLowerCase()===p.name.toLowerCase())){report.push({name:p.name,same:true});continue}
  if(!/^[A-Za-z0-9_-]+$/.test(p.name)){report.push({name:p.name,skipped:'ชื่อไฟล์มีอักขระที่ลงทะเบียนไม่ได้ (ใช้ได้เฉพาะ A-Z a-z 0-9 _ -)'});continue}
  let t=p.tmpl?kit.mods.find(m=>m.modelName===p.tmpl):null,guessed=false;
  if(!t){const low=p.name.toLowerCase();for(const m of kit.mods)if(low.includes(m.modelName.toLowerCase())&&(!t||m.modelName.length>t.modelName.length))t=m;if(!t){t=kit.mods[0];guessed=true}}
  let blk=text.slice(t.start,t.end).replace('<modelName>'+t.modelName+'</modelName>','<modelName>'+p.name+'</modelName>')
   .replace('<modShopLabel>'+t.modelName+'</modShopLabel>','<modShopLabel>'+p.name+'</modShopLabel>');
  const lead=text.slice(text.lastIndexOf('\n',t.start)+1,t.start),indent=/^\s*$/.test(lead)?lead:'        ',last=kit.mods[kit.mods.length-1];
  text=text.slice(0,last.end)+eol+indent+blk+text.slice(last.end);report.push({name:p.name,tmpl:t.modelName,type:t.type,guessed,kit:kitName})}
 return{text,report}}
