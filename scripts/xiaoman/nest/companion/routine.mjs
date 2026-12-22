// Session-only decisions. Explicit interactions and photography own the rig.
// Cooldowns run on active simulation time, so background tabs cannot build
// up a queue of missed events.
export function routine(e,quiet,ready){
  if(e.paused||e.moving||e.scene!=='Room')return;
  if(e.holo)return quiet>1&&ready('screen')?'screen':null;
  if(e.reading)return quiet>9?'reading':null;
  if(quiet<5)return;
  if((e.night||e.cold>.51)&&quiet>75&&ready('rug'))return 'rug';
  if(e.term==='xiaoman'&&ready('festival'))return 'festival';
  if(!e.night&&e.sun<.19&&ready('morning'))return 'morning';
  if((e.sky==='Rain'||e.drizzle)&&ready('rain'))return 'rain';
  if(!e.night&&e.sun>=.5&&e.sun<.84&&e.direct>.27&&e.temp>12&&ready('sun'))return 'sun';
  if(e.night&&quiet>32&&ready('yawn'))return 'yawn';
}

export const habits={
  // Cooldown, expression, then action, duration and optional gaze.
  morning:[480,'Calm',['Stretch',2.3],['Stand',.72],['Groom',3.1]],
  festival:[210,'Happy',['Listen',1.8],['Wave',1.98],['Wink',1.16]],
  screen:[12,'Curious',['Observe',3.7,-.62,.28]],
  rain:[36,'Curious',['Listen',1.72,.48,.18],['Observe',2.7,.82,.46],['Stand',.89,.31,.17]],
  reading:[0,'Calm',['Sit',Infinity,-.15,-.46]],
  sun:[96,'Calm',['Stretch',2.3,.1,.09],['Stand',.74],['Lie',16,.16,.04]],
  yawn:[90,'Drowsy',['Sit',1.98,.12,-.26],['Yawn',3.4],['Sit',2.6,.09,-.32]],
  rug:[210]
};
