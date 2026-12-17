import { createSecrets } from '../core/secrets.mjs';
import { secrets } from '../core/actions.mjs';

// The pending import only prepares a renderer. The current frame owns the
// choice of clip, so a late response cannot replay an interrupted discovery.
export function createDiscoveries(load, offset, preview) {
  const events = createSecrets(Math.random, () => {
    const hour = (Date.now() / 3600000 + offset() / 3600) % 24;
    return hour >= 22 || hour < 5;
  });
  let extras, prepare;
  let accent, accentStart, prior, previousHello;

  function pose(s, controls, rig, hello) {
    events.weather(s);
    if (prior !== s.turn || previousHello !== hello) {
      prior = s.turn;
      previousHello = hello;
      accent = events.accent(hello || s.action, s.time);
      accentStart = s.time;
    }
    if (accent && s.time - accentStart >= secrets[accent]) accent = null;
    const clip = Object.hasOwn(secrets, s.action) ? s.action : accent;
    if (clip || Object.hasOwn(secrets, preview)) {
      prepare ??= load(EXTRAS, module => { extras = module.createExtras(rig); });
      prepare();
    }
    extras?.pose(s, controls, clip, s.time - (accent ? accentStart : s.start));
  }
  return {
    events, pose,
    draw() { extras?.draw(); },
    clear() { extras?.clear(); accent = null; }
  };
}
