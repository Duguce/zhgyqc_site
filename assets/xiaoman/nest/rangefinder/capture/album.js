import {grade,stocks} from './film.js';

// Only persist local photos. A blocked database or a full quota leaves the
// original blob available for download for the rest of this page session.
const temporary = new Map();
let connection;
function database() {
  if (!connection) connection = new Promise((resolve,reject)=>{
    const request = indexedDB.open('xiaoman.nest.camera',2);
    request.onupgradeneeded = ({oldVersion})=>{
      const db=request.result;
      const photos=oldVersion ? request.transaction.objectStore('photos') : db.createObjectStore('photos',{keyPath:'id'});
      photos.createIndex('time','time');
      db.createObjectStore('thumbs',{keyPath:'id'});
    };
    request.onerror = ()=>reject(request.error);
    request.onblocked = ()=>reject(new Error('Photo database blocked'));
    request.onsuccess = ()=>{
      const db = request.result;
      db.onversionchange = ()=>{ db.close(); connection=null; };
      resolve(db);
    };
  });
  return connection;
}
async function access(write,fn) {
  const db = await database();
  return new Promise((resolve,reject)=>{
    const tx = db.transaction(['photos','thumbs'],write?'readwrite':'readonly');
    const result = fn(tx.objectStore('photos'),tx.objectStore('thumbs'));
    tx.oncomplete = ()=>resolve(result.result);
    tx.onabort = ()=>reject(tx.error || result.error);
  });
}
// Some private WebKit stores accept Blob in put(), then fail the whole
// transaction while preparing the file. Retry the same ID as PNG bytes.
let binary = false;
function unpack(value) {
  return value instanceof ArrayBuffer ? new Blob([value],{type:'image/png'}) : value;
}
function persist(photo) {
  const {blob,...preview}=photo;
  return access(true,(s,t)=>{
    t.put(preview);
    return s.put(photo);
  });
}
async function write(photo) {
  if (!binary) {
    try { return await persist(photo); }
    catch (error) {
      if (!['UnknownError','DataCloneError'].includes(error?.name)) throw error;
      binary = true;
    }
  }
  const [blob,thumb] = await Promise.all([photo.blob.arrayBuffer(),photo.thumb.arrayBuffer()]);
  return persist({...photo,blob,thumb});
}
export async function count() {
  return temporary.size + await access(false,s=>s.count()).catch(()=>0);
}
export async function list() {
  if (!temporary.size) return access(false,s=>s.index('time').getAllKeys()).then(ids=>ids.reverse(),()=>[]);
  const times=new Map();
  await access(false,s=>{
    const cursor=s.index('time').openKeyCursor(null,'prev');
    cursor.onsuccess=()=>{
      const row=cursor.result;
      if (row) { times.set(row.primaryKey,row.key); row.continue(); }
    };
    return cursor;
  }).catch(()=>{});
  for (const [id,p] of temporary) times.set(id,p.time);
  return [...times.keys()].sort((a,b)=>times.get(b)-times.get(a));
}
export async function read(id,small=false) {
  let item=temporary.get(id);
  if (!item && small) item=await access(false,(_,t)=>t.get(id));
  if (!item) {
    item=await access(false,s=>s.get(id));
    // Backfill v1 negatives one visible page at a time.
    if (small && item) {
      const {blob,...preview}=item;
      access(true,(_,t)=>t.put(preview)).catch(()=>{});
    }
  }
  return item && {...item,blob:unpack(item.blob),thumb:unpack(item.thumb)};
}
export async function save(photo) {
  temporary.set(photo.id,photo);
  try {
    await write(photo);
    temporary.delete(photo.id);
    return true;
  } catch { return false; }
}
export async function decode(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}
export function png(canvas) {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob ? resolve(blob) : reject(new Error('Encoding failed')),'image/png'));
}

// Pass a local view to the projector. No file URL is ever sent to the
// embedded browser, site history or the public photo-wall selection.
// Always develop the stored negative. A second edit never grades an
// already processed PNG, and old rolls without settings remain neutral.
async function develop(photo,withThumb=false) {
  const original=!photo.film && !photo.grain;
  if (original && !withThumb) return [photo.blob];
  const source=await decode(photo.blob);
  const frame=grade(source,photo);
  if (frame===source && !original) throw new Error('Film unavailable');
  function encode(w,h) {
    const copy=document.createElement('canvas');
    copy.width=w;
    copy.height=h;
    const ctx=copy.getContext('2d');
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(frame,0,0,w,h);
    return png(copy);
  }
  // Both copies must be taken before the shared GPU frame is recycled.
  return Promise.all([original ? photo.blob : encode(1500,1000),withThumb && encode(360,240)]);
}

export async function project(photo) {
  const [developed]=await develop(photo).catch(()=>[photo.blob]);
  return {showPrint(panel){
    const bar = document.createElement('div');
    const image = new Image();
    let url = URL.createObjectURL(developed);
    image.alt = photo.caption;
    image.src = url;
    image.className = 'negative';
    const download = document.createElement('a');
    download.href = url;
    download.download = 'QY35-'+photo.time+'.png';
    download.textContent = 'Download';
    const action = document.createElement('button');
    const status = document.createElement('span');
    status.setAttribute('role','status');
    const normal = ()=>{
      action.textContent = 'Delete';
      status.textContent = temporary.has(photo.id) ? 'Session only' : photo.caption;
    };
    normal();
    bar.className = 'print-tools';
    const picker=document.createElement('select');
    picker.setAttribute('aria-label','Film');
    stocks.forEach((name,i)=>picker.add(new Option(name,i)));
    const grain=document.createElement('input');
    grain.type='checkbox';
    grain.setAttribute('aria-label','Grain');
    const label=document.createElement('label');
    label.append(grain,'Grain');
    picker.value=photo.film || 0;
    grain.checked=!!photo.grain;
    if (developed===photo.blob && (photo.film || photo.grain)) {
      picker.value=0;
      grain.checked=false;
      status.textContent='Film unavailable · Original';
    }
    bar.append(status,picker,label,download,action);
    panel.classList.add('printing');
    panel.querySelector('header').prepend(bar);
    panel.querySelector('.display').append(image);
    let timer,removed=false,confirm=false;
    let closed=false;
    picker.onchange=grain.onchange=async ()=>{
      clearTimeout(timer);
      confirm=false;
      picker.disabled=grain.disabled=action.disabled=true;
      const next={...photo,film:+picker.value,grain:grain.checked};
      let pending;
      try {
        const [blob,thumb]=await develop(next,true);
        next.thumb=thumb;
        pending=URL.createObjectURL(blob);
        const loaded=new Image();
        loaded.src=pending;
        await loaded.decode();
        if (closed) return;
        await save(next);
        if (closed) return;
        photo=next;
        image.src=download.href=pending;
        URL.revokeObjectURL(url);
        url=pending;
        pending=null;
        normal();
      } catch {
        picker.value=photo.film || 0;
        grain.checked=!!photo.grain;
        normal();
        status.textContent='Film unavailable';
      } finally {
        if (pending) URL.revokeObjectURL(pending);
        picker.disabled=grain.disabled=action.disabled=false;
      }
    };
    action.onclick = async ()=>{
      clearTimeout(timer);
      if (!removed && !confirm) {
        confirm = true;
        action.textContent = 'Confirm delete';
        timer = setTimeout(()=>{confirm=false; normal();},4200);
        return;
      }
      action.disabled = picker.disabled = grain.disabled = true;
      try {
        if (removed) {
          await save(photo);
          removed = false;
          image.hidden = download.hidden = false;
          normal();
        } else {
          if (!temporary.delete(photo.id)) await access(true,(s,t)=>{ t.delete(photo.id); return s.delete(photo.id); });
          removed = image.hidden = download.hidden = true;
          action.textContent = 'Undo';
          status.textContent = 'Photo deleted';
        }
      } catch { status.textContent = 'Could not delete'; }
      action.disabled = confirm = false;
      picker.disabled=grain.disabled=removed;
    };
    return ()=>{
      closed=true;
      clearTimeout(timer);
      image.remove();
      bar.remove();
      panel.classList.remove('printing');
      URL.revokeObjectURL(url);
    };
  }};
}
