import { duration, pageInterval } from './leaf.mjs';

export function pages(room,reduced) {
  const canvas = room.querySelector('.page-turn');
  const art = room.querySelector('.surface');
  const book = room.querySelector('.book');
  const pet = document.getElementById('resident');
  const root = document.documentElement;
  const demo = document.querySelector('meta[data-preview]') && new URLSearchParams(location.search).get('turn') === 'demo';
  const interval = () => demo ? 6 : pageInterval(+root.style.getPropertyValue('--breeze'),Math.random());
  const spread = room.querySelector('.spread');
  let remaining = demo ? 2 : interval(), elapsed = 0, flutter = false;
  let renderer, ink, loading, alternate = false, faces;
  function prepare() {
    if (loading) return;
    loading = import(spread.dataset.ink).then(module=>{ renderer=module; })
      .catch(()=>{ /* Missing optional art leaves the painted book intact. */ });
  }
  // The exposed right leaf changes first. The verso becomes the new left
  // page only at contact, so neither side duplicates the moving artwork.
  function underneath() {
    const right = faces && !flutter ? !alternate : alternate;
    spread.hidden = !ink || !(right || alternate);
    if (spread.hidden) return;
    const ctx = spread.getContext('2d');
    if (!ctx) return;
    ctx.resetTransform();
    ctx.clearRect(0,0,spread.width,spread.height);
    if (right) renderer.draw(spread,[ink,ink],0,false,false,0,true);
    if (alternate) renderer.draw(spread,[ink,ink],duration,false,false,0,true);
  }
  function reset() {
    canvas.hidden = true;
    faces = null;
    elapsed = 0;
    remaining = interval();
    underneath();
    room.dispatchEvent(new Event('landed'));
  }
  if (demo && !reduced.matches) prepare();
  window.addEventListener('resize',underneath);
  reduced.addEventListener('change',reset);
  new MutationObserver(()=>{
    alternate = false;
    reset();
  }).observe(book,{attributeFilter:['href']});
  return (dt,mode) => {
    if (reduced.matches || mode==='reading' || mode==='hidden') return;
    if (canvas.hidden) {
      if ((mode!=='room' && mode!=='desk') || book.hasAttribute('href') || pet.classList.contains('resting')) return;
      const {sky,period} = root.dataset;
      if (sky==='snow' && period==='night') return;
      const resting = Number(pet.style.getPropertyValue('--grip-rest'))>.5;
      remaining -= dt*(resting ? .18 : 1);
      const wet = sky==='rain' || sky==='snow';
      if (remaining<5) {
        prepare();
        if (!renderer) return;
        if (!wet && !ink) ink = renderer.journal();
      }
      if (remaining>0) return;
      flutter = !ink || wet || (!demo && +root.style.getPropertyValue('--breeze')>.65 && Math.random()<.55);
      faces = alternate ? [ink,art] : [art,ink || art];
      canvas.hidden = false;
      underneath();
    }
    elapsed += Math.min(.05,dt);
    if (elapsed>=duration) {
      if (!flutter) alternate = !alternate;
      return reset();
    }
    return renderer.draw(canvas,faces,elapsed,flutter,room.classList.contains('lit'),+root.style.getPropertyValue('--cast-x'));
  };
}
