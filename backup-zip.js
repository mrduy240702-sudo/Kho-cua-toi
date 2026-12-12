import {BlobReader,BlobWriter,ZipReader,ZipWriter} from 'https://cdn.jsdelivr.net/npm/@zip.js/zip.js@2.7.57/+esm';

const STORE_NAMES=['vaults','groups','media','mediaBlobs','mediaOrder','settings','musicCollections','musicItems','musicAudio','musicArtwork'];
const META_NAMES=['vaults','groups','media','mediaOrder','musicCollections','musicItems','settings'];
const MAX_ENTRIES=5000,MAX_MANIFEST=100*1024*1024,MAX_PAYLOAD=1024*1024*1024,MAX_ONE=512*1024*1024;

const sha256=async blob=>{
 const bytes=await blob.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
};
const safe=s=>{
 const bytes=new TextEncoder().encode(String(s));let binary='';
 for(const b of bytes)binary+=String.fromCharCode(b);
 return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
};
const safePath=p=>typeof p==='string'&&p.length>0&&!p.startsWith('/')&&!p.includes('\\')&&!p.split('/').some(x=>!x||x==='.'||x==='..')&&!/^[a-zA-Z]:/.test(p);
const readAll=(db,name)=>new Promise((resolve,reject)=>{
 const tx=db.transaction(name,'readonly'),r=tx.objectStore(name).getAll();
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const readOne=(db,name,key)=>new Promise((resolve,reject)=>{
 const tx=db.transaction(name,'readonly'),r=tx.objectStore(name).get(key);
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
const dataUrlBlob=async value=>{
 if(typeof value!=='string'||!value.startsWith('data:'))return null;
 const response=await fetch(value);return response.blob();
};
const blobDataUrl=blob=>new Promise((resolve,reject)=>{
 const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
});
const jsonBlob=value=>new Blob([JSON.stringify(value)],{type:'application/json'});

export async function exportBackupZip(db,onProgress=()=>{},options={}){
 for(const name of STORE_NAMES)if(!db.objectStoreNames.contains(name))throw new Error('Thiếu kho dữ liệu '+name+'. Dừng sao lưu để tránh thiếu dữ liệu.');
 const records={};
 for(const name of ['vaults','groups','media','mediaOrder','musicCollections','musicItems'])records[name]=await readAll(db,name);
 const settings=await readAll(db,'settings');
 records.settings=settings.filter(x=>x?.key==='main'||x?.key==='music-home');
 const excluded=settings.filter(x=>!['main','music-home'].includes(x?.key)).map(x=>'settings.'+String(x?.key||'unknown'));
 const manifest={format:'kho-cua-tui-backup-zip',formatVersion:2,exporterVersion:'app-zip-1.0',appVersion:'0.2.75',createdAt:new Date().toISOString(),counts:{},records,payloads:[],excluded:['settings.security','settings.music-player','mediaThumbnails (regenerable cache)',...excluded]};
 if(options.subset){
  records.media=records.media.filter(x=>options.subset.mediaIds.has(x.id));
  records.musicItems=records.musicItems.filter(x=>options.subset.musicIds.has(x.id));
 }
 for(const [k,v] of Object.entries(records))manifest.counts[k]=v.length;
 const files=[];
 const addPayload=async(path,blob,kind,recordId)=>{
  if(!(blob instanceof Blob))throw new Error('Payload không hợp lệ: '+path);
  if(blob.size>MAX_ONE)throw new Error('Tệp vượt giới hạn 512 MB: '+path);
  const hash=await sha256(blob);
  files.push({path,blob});
  manifest.payloads.push({path,kind,recordId,size:blob.size,mime:blob.type||'application/octet-stream',sha256:hash});
  onProgress('Đã chuẩn bị '+manifest.payloads.length+' payload: '+path);
 };
 for(const m of records.media){
  const rec=await readOne(db,'mediaBlobs',m.id);
  if(!rec||!(rec.blob instanceof Blob))throw new Error('Thiếu file gốc media, hủy sao lưu: '+(m.name||m.id));
  if(m.size!=null&&Number(m.size)!==rec.blob.size)throw new Error('Kích thước media không khớp: '+(m.name||m.id));
  await addPayload('payload/media/'+safe(m.id)+'/original',rec.blob,'media-original',m.id);
 }
 for(const item of records.musicItems){
  if(item.kind!=='audio')continue;
  const rec=await readOne(db,'musicAudio',item.id);
  if(!rec||!(rec.blob instanceof Blob))throw new Error('Thiếu file nhạc gốc: '+(item.name||item.id));
  if(item.size!=null&&Number(item.size)!==rec.blob.size)throw new Error('Kích thước MP3 không khớp: '+(item.name||item.id));
  await addPayload('payload/music/'+safe(item.id)+'/audio',rec.blob,'music-audio',item.id);
  const art=await readOne(db,'musicArtwork',item.id);
  if(art?.blob instanceof Blob)await addPayload('payload/music/'+safe(item.id)+'/artwork',art.blob,'music-artwork',item.id);
 }
 for(const collection of records.musicCollections){
  for(const field of ['cover','iconImage']){
   const blob=await dataUrlBlob(collection?.[field]);
   if(blob){const path='payload/music-collections/'+safe(collection.id)+'/'+field;await addPayload(path,blob,'collection-image',collection.id);delete collection[field];collection[field+'Payload']=path;}
  }
 }
 for(const key of ['main','music-home']){
  const setting=records.settings.find(x=>x.key===key);if(!setting?.value)continue;
  const fields=key==='main'?['wallpaper','homeHeroImage']:['cover','iconImage','background','image'];
  for(const field of fields){
   const blob=await dataUrlBlob(setting.value[field]);
   if(blob){const path='payload/settings/'+key+'-'+field;await addPayload(path,blob,'setting-image',key+':'+field);delete setting.value[field];setting.value[field+'Payload']=path;}
  }
 }
 for(const name of META_NAMES){
  const blob=jsonBlob(records[name]);
  await addPayload('metadata/'+name+'.json',blob,'metadata',name);
 }
 const zipWriter=new ZipWriter(new BlobWriter('application/zip'));
 for(const file of files)await zipWriter.add(file.path,new BlobReader(file.blob),file.path.startsWith('payload/')?{level:0}:undefined);
 await zipWriter.add('manifest.json',new BlobReader(jsonBlob(manifest)));
 const archive=await zipWriter.close();
 const filename=options.filename||('kho-cua-tui-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zip');
 const summary={payloads:manifest.payloads.length,bytes:archive.size,counts:manifest.counts};
 if(options.deliver==='return')return {...summary,archive,filename};
 const url=URL.createObjectURL(archive),a=document.createElement('a');
 a.href=url;a.download=filename;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 return summary;
}

export async function importBackupZip(db,file,onProgress=()=>{}){
 if(!(file instanceof Blob)||file.size<22)throw new Error('File ZIP không hợp lệ.');
 const reader=new ZipReader(new BlobReader(file));
 try{
  const entries=await reader.getEntries();
  if(entries.length>MAX_ENTRIES)throw new Error('ZIP có quá nhiều entry.');
  // Bỏ qua mục thư mục và rác của macOS; nếu cả ZIP bị nén trong một thư mục gốc, bỏ tiền tố đó.
  const files=entries.filter(e=>!e.directory&&!e.filename.startsWith('__MACOSX/')&&!e.filename.endsWith('.DS_Store'));
  const names=files.map(e=>e.filename);
  let prefix='';
  if(!names.includes('manifest.json')){
    const nested=names.filter(n=>n.endsWith('/manifest.json')&&n.split('/').length===2);
    if(nested.length===1){const p=nested[0].slice(0,-'manifest.json'.length);if(names.every(n=>n.startsWith(p)))prefix=p;}
  }
  const map=new Map();
  for(const entry of files){
    const name=prefix?entry.filename.slice(prefix.length):entry.filename;
    if(!safePath(name)||map.has(name))throw new Error('Đường dẫn ZIP không hợp lệ hoặc bị trùng: '+entry.filename);
    map.set(name,entry);
  }
  const manifestEntry=map.get('manifest.json');
  if(!manifestEntry)throw new Error('Không thấy manifest.json trong ZIP. File này có thể không phải bản sao lưu của app. Các mục đầu: '+names.slice(0,5).join(', ')+'.');
  if(manifestEntry.uncompressedSize>MAX_MANIFEST)throw new Error('manifest.json quá lớn ('+Math.round(manifestEntry.uncompressedSize/1048576)+' MB, giới hạn '+Math.round(MAX_MANIFEST/1048576)+' MB).');
  const manifest=JSON.parse(await (await manifestEntry.getData(new BlobWriter())).text());
  if(manifest.format!=='kho-cua-tui-backup-zip'||manifest.formatVersion!==2)throw new Error('Chỉ hỗ trợ ZIP Kho của tôi formatVersion 2.');
  if(!manifest.records||!Array.isArray(manifest.payloads))throw new Error('Manifest thiếu dữ liệu.');
  for(const key of META_NAMES)if(!Array.isArray(manifest.records[key])||manifest.counts?.[key]!==manifest.records[key].length)throw new Error('Metadata/count không hợp lệ: '+key);
  const payloadMap=new Map();let total=0;
  for(let i=0;i<manifest.payloads.length;i++){
   const p=manifest.payloads[i];if(!safePath(p.path)||payloadMap.has(p.path))throw new Error('Payload path bị trùng/không hợp lệ.');
   if(!Number.isSafeInteger(p.size)||p.size<0||p.size>MAX_ONE||!/^[a-f0-9]{64}$/i.test(p.sha256||''))throw new Error('Thông tin payload không hợp lệ.');
   total+=p.size;if(total>MAX_PAYLOAD)throw new Error('Tổng payload vượt 1 GB.');
   const entry=map.get(p.path);if(!entry||entry.uncompressedSize!==p.size)throw new Error('Thiếu payload hoặc sai kích thước: '+p.path);
   const payloadMime=/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(p.mime||'')&&p.mime!=='application/octet-stream'?p.mime:undefined;
   const blob=await entry.getData(new BlobWriter(payloadMime));if(blob.size!==p.size||await sha256(blob)!==p.sha256.toLowerCase())throw new Error('SHA-256 không khớp: '+p.path);
   payloadMap.set(p.path,{...p,blob});onProgress('Đã xác minh '+(i+1)+'/'+manifest.payloads.length+' payload');
  }
  for(const key of META_NAMES){
   const p=payloadMap.get('metadata/'+key+'.json');if(!p)throw new Error('Thiếu metadata/'+key+'.json');
   const data=JSON.parse(await p.blob.text());
   if(JSON.stringify(data)!==JSON.stringify(manifest.records[key]))throw new Error('Metadata không khớp manifest: '+key);
  }
  const hasPath=path=>payloadMap.has(path);
  for(const m of manifest.records.media){const path='payload/media/'+safe(m.id)+'/original';if(!hasPath(path))throw new Error('Thiếu file gốc: '+(m.name||m.id));}
  for(const item of manifest.records.musicItems){if(item.kind==='audio'&&!hasPath('payload/music/'+safe(item.id)+'/audio'))throw new Error('Thiếu file nhạc: '+(item.name||item.id));}
  const restored={};
  for(const name of META_NAMES)restored[name]=manifest.records[name].map(x=>({...x}));
  const mediaBlobs=[],musicAudio=[],musicArtwork=[];
  for(const p of payloadMap.values()){
   if(p.kind==='media-original')mediaBlobs.push({id:p.recordId,blob:p.blob});
   else if(p.kind==='music-audio')musicAudio.push({id:p.recordId,blob:p.blob});
   else if(p.kind==='music-artwork')musicArtwork.push({id:p.recordId,blob:p.blob});
   else if(p.kind==='collection-image'){
    const row=restored.musicCollections.find(x=>x.id===p.recordId);if(!row)throw new Error('Ảnh bìa không khớp bộ sưu tập.');
    const field=p.path.split('/').pop();if(!['cover','iconImage'].includes(field))throw new Error('Trường ảnh collection không hợp lệ.');
    row[field]=await blobDataUrl(p.blob);delete row[field+'Payload'];
   }else if(p.kind==='setting-image'){
    const [key,field]=String(p.recordId).split(':');const row=restored.settings.find(x=>x.key===key);
    if(!row||!row.value||!['wallpaper','homeHeroImage','cover','iconImage','background','image'].includes(field))throw new Error('Ảnh cài đặt không khớp.');
    row.value[field]=await blobDataUrl(p.blob);delete row.value[field+'Payload'];
   }
  }
  for(const p of payloadMap.values())if(!['media-original','music-audio','music-artwork','collection-image','setting-image','metadata'].includes(p.kind))throw new Error('Loại payload không hỗ trợ: '+p.kind);
  if(mediaBlobs.length!==restored.media.length)throw new Error('Số file gốc media không khớp metadata.');
  if(musicAudio.length!==restored.musicItems.filter(x=>x.kind==='audio').length)throw new Error('Số file nhạc không khớp metadata.');
  // One IndexedDB transaction: either all imported records are committed, or none are.
  const tx=db.transaction(STORE_NAMES,'readwrite');
  const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('Nhập ZIP bị hủy; dữ liệu hiện có được giữ nguyên.'));tx.onerror=()=>reject(tx.error||new Error('Giao dịch nhập ZIP thất bại.'));});
  const putAll=(store,rows)=>{const target=tx.objectStore(store);for(const row of rows)target.put(row);};
  putAll('vaults',restored.vaults);putAll('groups',restored.groups);putAll('media',restored.media);
  putAll('mediaBlobs',mediaBlobs);putAll('mediaOrder',restored.mediaOrder);putAll('settings',restored.settings);
  putAll('musicCollections',restored.musicCollections);putAll('musicItems',restored.musicItems);
  putAll('musicAudio',musicAudio);putAll('musicArtwork',musicArtwork);
  await done;
  return {counts:Object.fromEntries(META_NAMES.map(k=>[k,restored[k].length])),payloads:payloadMap.size};
 }finally{await reader.close();}
}


// Chia bản sao lưu thành nhiều ZIP nhỏ (mỗi phần là một bản sao lưu đầy đủ hợp lệ, nhập lần lượt từng phần).
// Cách này giữ bộ nhớ thấp để iPhone không bị sập khi sao lưu kho lớn.
export async function planBackupParts(db,maxBytes=60*1024*1024){
 const media=await readAll(db,'media'),music=await readAll(db,'musicItems');
 const items=[...media.map(x=>({kind:'media',id:x.id,size:Number(x.size)||0})),...music.filter(x=>x.kind==='audio').map(x=>({kind:'music',id:x.id,size:Number(x.size)||0}))];
 const parts=[];let cur=null;
 for(const it of items){
  if(!cur||(cur.bytes>0&&cur.bytes+it.size>maxBytes)){cur={mediaIds:new Set(),musicIds:new Set(),bytes:0};parts.push(cur);}
  (it.kind==='media'?cur.mediaIds:cur.musicIds).add(it.id);cur.bytes+=it.size;
 }
 // Nhạc không phải audio (nếu có) và dữ liệu còn lại đi cùng phần cuối.
 for(const m of music)if(m.kind!=='audio'){if(!parts.length)parts.push({mediaIds:new Set(),musicIds:new Set(),bytes:0});parts[parts.length-1].musicIds.add(m.id);}
 if(!parts.length)parts.push({mediaIds:new Set(),musicIds:new Set(),bytes:0});
 return parts;
}
