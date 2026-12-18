// Only persist local photos. A blocked database or a full quota leaves the
// original blob available for download for the rest of this page session.
const temporary = new Map();
let connection;
function database() {
  if (!connection) connection = new Promise((resolve,reject)=>{
    const request = indexedDB.open('xiaoman.nest.camera',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('photos',{keyPath:'id'});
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
    const tx = db.transaction('photos',write?'readwrite':'readonly');
    const result = fn(tx.objectStore('photos'));
    tx.oncomplete = ()=>resolve(result.result);
    tx.onabort = ()=>reject(result.error || tx.error);
  });
}
// Some private WebKit stores accept Blob in put(), then fail the whole
// transaction while preparing the file. Retry the same ID as PNG bytes.
let binary = false;
function unpack(value) {
  return value instanceof ArrayBuffer ? new Blob([value],{type:'image/png'}) : value;
}
async function write(photo) {
  if (!binary) {
    try { return await access(true,s=>s.put(photo)); }
    catch (error) {
      if (!['UnknownError','DataCloneError'].includes(error?.name)) throw error;
      binary = true;
    }
  }
  const [blob,thumb] = await Promise.all([photo.blob.arrayBuffer(),photo.thumb.arrayBuffer()]);
  return access(true,s=>s.put({...photo,blob,thumb}));
}
export async function count() {
  return temporary.size + await access(false,s=>s.count()).catch(()=>0);
}
export async function list() {
  const saved = await access(false,s=>s.getAll()).catch(()=>[]);
  const all = new Map();
  for (const item of saved) {
    const blob = unpack(item.blob);
    if (blob instanceof Blob && blob.type==='image/png')
      all.set(item.id,{...item,blob,thumb:unpack(item.thumb)});
  }
  for (const [id,p] of temporary) all.set(id,p);
  return [...all.values()].sort((a,b)=>b.time-a.time);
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
export function project(photo) {
  return {showPrint(panel){
    const bar = document.createElement('div');
    const image = new Image();
    const url = URL.createObjectURL(photo.blob);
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
    bar.append(status,download,action);
    panel.classList.add('printing');
    panel.querySelector('header').prepend(bar);
    panel.querySelector('.display').append(image);
    let timer,removed=false,confirm=false;
    action.onclick = async ()=>{
      clearTimeout(timer);
      if (!removed && !confirm) {
        confirm = true;
        action.textContent = 'Confirm delete';
        timer = setTimeout(()=>{confirm=false; normal();},4200);
        return;
      }
      action.disabled = true;
      try {
        if (removed) {
          await save(photo);
          removed = false;
          image.hidden = download.hidden = false;
          normal();
        } else {
          if (!temporary.delete(photo.id)) await access(true,s=>s.delete(photo.id));
          removed = image.hidden = download.hidden = true;
          action.textContent = 'Undo';
          status.textContent = 'Photo deleted';
        }
      } catch { status.textContent = 'Could not delete'; }
      action.disabled = confirm = false;
    };
    return ()=>{
      clearTimeout(timer);
      image.remove();
      bar.remove();
      panel.classList.remove('printing');
      URL.revokeObjectURL(url);
    };
  }};
}
