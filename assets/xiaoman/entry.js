const feather = document.querySelector('#xm > button');
// Move the drawing before the deferred weather script mounts the scene.
const scene = document.querySelector('#weather-landscape')?.content;
scene?.querySelector('use[href="#ridge-wall"]')?.parentNode.append(feather.querySelector('#xm-plume'));
feather.hidden = false;
let retry = 0;
feather.onclick = async () => {
  if (feather.hasAttribute('aria-busy')) return;
  feather.setAttribute('aria-busy', 'true');
  try {
    const url = feather.dataset.module + (retry ? '?retry=' + retry : '');
    const pet = await import(url);
    feather.removeAttribute('title');
    feather.setAttribute('aria-label', 'Summon Xiaoman');
    pet.summon(feather);
  } catch {
    retry++;
    feather.title = 'Could not load Xiaoman. Try again';
    feather.setAttribute('aria-label', feather.title);
  } finally {
    feather.removeAttribute('aria-busy');
  }
};
