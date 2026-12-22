// One six-frame sheet per open camera. Ignore async decodes after a turn,
// a switch back to live view or disposal of the session.
export function playback({read,decode,grade},album,panel,output,update) {
  let sheet;
  async function thumbnails(photos,start) {
    const items=await Promise.all(photos.slice(start,start+6).map(id=>read(id,true).catch(()=>null)));
    const images=await Promise.all(items.map(p=>p && decode(p.thumb).catch(()=>null)));
    return {items,images};
  }

  return async function show(photos,index,mode,current) {
    const start=index-index%6;
    const grid=mode==='album';
    let photo,decoded;
    if (grid) {
      if (sheet?.photos!==photos || sheet.start!==start) sheet={photos,start,pending:thumbnails(photos,start)};
      const {items,images}=await sheet.pending;
      photo=items[index-start];
      decoded=images;
    } else {
      photo=await read(photos[index]).catch(()=>null);
      if (!current()) return;
      decoded=[photo && await decode(photo.blob).catch(()=>null)];
    }
    if (!current()) return;
    if (!photo) { output.value='Photo unavailable'; return; }
    if (!grid && decoded[0]) decoded[0]=grade(decoded[0],photo);
    panel.dataset.photo = photo.id;
    panel.dataset.mode = mode;
    panel.dataset.number = index+1;
    const count = (index+1)+' / '+photos.length;
    output.value = 'Nest '+count+' '+photo.caption;
    const meta = {local:true,taken:new Date(photo.time).toLocaleString('en-GB'),camera:'QY 35',iso:photo.exposure.iso};
    update(album.paint({mode,images:decoded,image:decoded[0],alpha:1,slot:index-start,
      meta,count,title:photo.caption,failed:!decoded[grid ? index-start : 0]}));
  };
}
