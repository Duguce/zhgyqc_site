import {phenologyAt} from '../core/weather.js';

// The crossing is an instant, independent of the visitor's civil date.
// Interpolate vegetation slowly even if the room stays open across terms.
export function almanac(env,now,southern,preview){
  const {id,localId,season,silk,growth,end,peak}=phenologyAt(now,southern,preview);
  env.term=id;
  env.season=season;
  env.silk=silk;
  env.growth=growth;
  // A solar term can soften observed rain with mist, never create rain.
  env.drizzle=localId==='qingming'&&env.sky==='Rain'?.13*peak:0;
  env.solstice=localId==='dongzhi';
  env.lush=localId==='xiazhi'?peak:0;
  env.frost=.12*growth[3]+peak*(localId==='shuangjiang'?.14:localId==='xiaoxue'?.25:0);
  env.morningDew=localId==='bailu'?peak:0;
  return Math.min(end,now+60000);
}
