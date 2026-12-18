// Two short, damped transients. Only create an audio context on a gesture
// while sound is enabled, and release it when the camera leaves the hand.
let muted = true;
export function shutterSound() {
  let audio;
  const arm = ()=>{
    if (muted || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      if (audio.state==='suspended') audio.resume().catch(()=>{});
    } catch { /* Sound is optional. */ }
  };
  function play() {
    if (muted || audio?.state!=='running') return;
    for (const [delay,hz,level] of [[0,830,.045],[.042,535,.032]]) {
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
  const close = ()=>{ audio?.close().catch(()=>{}); audio=null; };
  return {arm,play,close,toggle(){
    muted = !muted;
    if (muted) close();
    else arm();
    return muted ? 'Silent shutter' : 'Shutter sound on';
  }};
}
