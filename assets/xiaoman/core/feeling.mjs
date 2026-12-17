// Short-lived feelings use visible seconds, never wall time or local storage.
// The same small set of continuous values drives timing, posture and attention.
export function createFeeling() {
  let last, turn, met, trust, fed, wary, excitement, focus, fatigue;
  function update(s) {
    const { action, time, days } = s;
    if (last == null || time < last) {
      last = time;
      turn = -1;
      met = false;
      trust = fed = wary = excitement = focus = fatigue = 0;
    }
    if (s.arrival) {
      ({fed,trust,excitement,fatigue = 0} = s.arrival);
      delete s.arrival;
    }
    const dt = Math.min(.25, time - last);
    last = time;
    fatigue *= Math.exp(-dt / 10);
    trust *= Math.exp(-dt / 17);
    fed *= Math.exp(-dt / 14);
    wary *= Math.exp(-dt / 6);
    excitement *= Math.exp(-dt / 9);
    if (!met && days) {
      if (days.reunion) excitement = 1;
      met = true;
    }
    if (turn !== s.turn) {
      turn = s.turn;
      if (action === 'tumble' || action === 'startle') {
        wary = action === 'tumble' ? 1 : .48;
        trust = excitement = 0;
      } else if (action === 'pet' || action === 'shy' || action === 'nuzzle') {
        trust = Math.min(1, trust + .72);
        wary = 0;
      } else if (action === 'feed') {
        fed = Math.min(1, fed + .83);
        excitement = Math.max(excitement, .64);
        wary *= .35;
      } else if (action === 'play' || action === 'swat') excitement = 1;
      else if (action === 'sleep') excitement = wary = 0;
    }
    if (action === 'feed' && s.favorite) excitement = 1;
    if (['wake','feed','pet','play'].includes(action)) fatigue = 0;
    const tired = s.curl + (1 - s.curl) * Math.max(s.rest,.75*fatigue) * (s.weather.night ? .99 : .68);
    const attentive = ['study','notice','glance','curious','circle','swat','inspect','melt'].includes(action);
    const target = (attentive ? .9 : .26 * excitement) + .41 * wary - .62 * tired;
    focus += (target - focus) * (1 - Math.exp(-dt * (target > focus ? 7 : 3)));
    return { trust, fed, wary, excitement, tired, focus };
  }
  return update;
}
