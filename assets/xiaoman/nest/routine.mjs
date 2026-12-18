// One decision per pause. Do not repeat a destination just because the
// forecast refreshes. A recently fed or tired animal prefers a quiet spot.
export function routine(random = Math.random) {
  // Leave room for the greeting before the first generic idle gesture.
  let next = 3.6 + 1.2*random(), touched = 0, first = true;
  const until = new Map();
  function pause(time, user = false) {
    if (user) touched = time;
    next = time + 9 + random()*8;
  }
  function choose(state, place, sky, lit, from) {
    const {time, feeling = {}, weather} = state;
    if (time < next || state.action) return;
    const night = weather.night;
    const bedtime = (night ? 39 : 78) * (sky === 'snow' ? .74 : 1);
    if (time - touched > bedtime - 12*(feeling.tired || 0)) return ['bed','yawn'];
    const choices = [];
    function offer(spot, action, weight) {
      if (spot !== place && time >= (until.get(spot) || 0) && weight>0) {
        choices.push({spot,action,weight});
      }
    }
    const wet = sky === 'rain' || sky === 'snow';
    offer('window', wet ? 'watch' : 'tilt', wet ? 7 : 1);
    offer('lamp','hug',lit && weather.warmth < .1 ? 5 : 0);
    offer('sun','sunbathe',weather.clear && !night && !weather.hot ? 5 : 0);
    offer('desk','study',first && from === 'blogs' ? 6 : 2);
    offer('rug',random()<.5 ? 'groom' : 'tail',2 + 4*(feeling.trust || 0));
    const total = choices.reduce((n,c)=>n+c.weight,0);
    let roll = random()*total;
    const quiet = feeling.fed > .45 || feeling.tired > .55;
    const chosen = first ? choices.sort((a,b)=>b.weight-a.weight)[0] : choices.find(c=>(roll-=c.weight)<0);
    first = false;
    pause(time);
    if (night) next += 5;
    if (!chosen || quiet) return [place,quiet ? 'breath' : 'groom'];
    until.set(chosen.spot,time+32);
    return [chosen.spot,chosen.action];
  }
  return {choose,pause};
}
