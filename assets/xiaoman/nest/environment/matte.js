// The landscape plate has a translucent window. Apply its SVG alpha transfer
// once at native resolution, before reveal. WebKit otherwise repeats the
// full-screen filter when the hanging feather starts or stops moving.
export function prepareMatte(room) {
  const source = room.querySelector('.base .study');
  const wide = matchMedia('(aspect-ratio > 3/2)');
  function render() {
    if (!wide.matches || !source.naturalWidth || !source.complete ||
        !source.currentSrc.includes('/study.') || room.classList.contains('matted')) return;
    const plates = [...room.querySelectorAll('.study')];
    const canvas = document.createElement('canvas');
    const w = canvas.width = source.naturalWidth;
    const h = canvas.height = source.naturalHeight;
    try {
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source,0,0);
      const pixels = ctx.getImageData(0,0,w,h);
      const rgba = pixels.data;
      for (let i=3;i<rgba.length;i+=4) rgba[i] = rgba[i]*3.5-255*2.26;
      ctx.putImageData(pixels,0,0);
      const feather = canvas.cloneNode();
      feather.getContext('2d').drawImage(canvas,0,0);
      for (const [i,layer] of [canvas,feather].entries()) {
        layer.className = 'plate';
        if (!i) {
          layer.setAttribute('role','img');
          layer.setAttribute('aria-label',source.alt);
        }
        plates[i].after(layer);
      }
      room.classList.add('matted');
    } catch { /* The original picture and SVG remain the fallback. */ }
  }
  source.addEventListener('load',render);
  wide.addEventListener('change',render);
  render();
}
