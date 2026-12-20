// Two short, damped transients. Only create an audio context on a gesture
// while sound is enabled, and release it when the camera leaves the hand.
let muted = true;
export function shutterSound(silent=false) {
  if (silent) return {arm(){},play(){},close(){},toggle:()=>'Silent shutter'};
  let audio;
  const arm = ()=>{
    if (muted || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state==='suspended') audio.resume().catch(()=>{});
    } catch { /* Sound is optional. */ }
  };
  const clicks={speed:[[0,790,.022],[.014,530,.01]],ev:[[0,1580,.014]],
    aperture:[[0,1020,.014],[.009,820,.006]],dial:[[0,1920,.009]]};
  let last=0;
  function play(kind,duration) {
    if (muted || audio?.state!=='running') return;
    if (clicks[kind]) {
      if (audio.currentTime-last<.022 && last) return;
      last=audio.currentTime;
    }
    const tones=clicks[kind] || (kind==='focus' ?
      [[0,1740,.01],[.022,2190,.008]] : [[0,830,.045],[Math.max(.042,duration),535,.032]]);
    for (const [delay,hz,level] of tones) {
      const at = audio.currentTime+delay;
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz,at);
      osc.frequency.exponentialRampToValueAtTime(hz*.42,at+.024);
      gain.gain.setValueAtTime(level,at);
      gain.gain.exponentialRampToValueAtTime(.0001,at+.036);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at+.04);
    }
  }
  const close = ()=>{ audio?.close().catch(()=>{}); audio=null; last=0; };
  return {arm,play,close,toggle(){
    muted = !muted;
    if (muted) close();
    else arm();
    return muted ? 'Silent shutter' : 'Shutter sound on';
  }};
}
