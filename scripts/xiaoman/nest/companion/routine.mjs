// Session-only decisions. Explicit interactions and photography own the rig.
// Cooldowns run on active simulation time, so background tabs cannot build
// up a queue of missed events.
export function routine(e,quiet,ready){
  if(e.paused||e.moving||e.scene!=='Room')return;
  if(e.holo)return quiet>1&&ready('screen')?'screen':null;
  if(e.reading)return quiet>9?'reading':null;
  // The swifts are in the opening for only a few seconds. Look up
  // promptly after a visitor releases the pointer, while they are there.
  if(quiet>1.4&&e.observe&&e.bird!=null&&ready('birds'))return 'birds';
  if(quiet<5)return;
  if((e.night||e.cold>.51)&&quiet>75&&ready('rug'))return 'rug';
  if(e.observe&&e.leaf&&ready('leaf'))return 'leaf';
  if(e.sky==='Rain'&&ready('rain'))return 'rain';
  if(e.term==='xiaoman'&&ready('festival'))return 'festival';
  if(e.dew>.4&&ready('dew'))return 'dew';
  if(!e.night&&e.sun<.19&&ready('morning'))return 'morning';
  if(!e.night&&e.sun>=.5&&e.sun<.84&&e.direct>.27&&e.temp>12&&ready('sun'))return 'sun';
  if(e.observe&&quiet>17&&ready('desk'))return 'desk';
  if(e.night&&quiet>32&&ready('yawn'))return 'yawn';
}

export const habits={
  // Cooldown, expression, then action, duration and optional gaze.
  birds:[82,'Curious',['Listen',1.51,-.62,.54],['Observe',2.9,.44,.63]],
  leaf:[31,'Curious',['Observe',1.64,.32,.47],['Listen',1.87,-.33,.2]],
  desk:[53,'Curious',['Listen',1.81,.86,-.2],['Observe',2.8,.16,-.68],['Sniff',2.1,-.85,-.23]],
  morning:[480,'Calm',['Stretch',2.3],['Stand',.72],['Groom',3.1]],
  festival:[210,'Happy',['Listen',1.8],['Wave',1.98],['Wink',1.16]],
  dew:[180,'Curious',['Observe',2.45,-.54,.29],['Sniff',1.88,-.47,.14]],
  screen:[12,'Curious',['Observe',3.7,-.62,.28]],
  rain:[36,'Curious',['Listen',1.72,.48,.18],['Observe',2.7,.82,.46],['Stand',.89,.31,.17]],
  reading:[0,'Calm',['Sit',Infinity,-.15,-.46]],
  sun:[96,'Calm',['Stretch',2.3,.1,.09],['Stand',.74],['Lie',16,.16,.04]],
  yawn:[90,'Drowsy',['Sit',1.98,.12,-.26],['Yawn',3.4],['Sit',2.6,.09,-.32]],
  rug:[210]
};
