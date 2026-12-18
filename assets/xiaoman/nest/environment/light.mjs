export const seasons = ['winter','spring','summer','autumn'];
export const times = { dawn:0, morning:.24, day:.5, afternoon:.76, dusk:1, night:.5 };
const clamp = n => Math.min(1, Math.max(0,n));
const lerp = (a,b,k) => a+(b-a)*k;
const mix = (a,b,k) => a.map((v,i) => lerp(v,b[i],k));
const rgb = color => 'rgb('+color.map(Math.round).join(',')+')';

// Zenith, horizon, ambient light and direct sunlight. Dawn and dusk are
// shared endpoints of the solar and lunar arcs.
const night = [[18,29,66],[77,103,148],.34,0];
const day = [
  [[152,163,206],[255,192,145],.73,.53],
  [[102,174,223],[255,236,192],.98,.85],
  [[73,160,225],[216,240,253],1.05,1],
  [[96,161,220],[255,224,161],.97,.86],
  [[122,101,166],[255,155,80],.68,.58]
];
function blend(a,b,t) {
  return [mix(a[0],b[0],t),mix(a[1],b[1],t),lerp(a[2],b[2],t),lerp(a[3],b[3],t)];
}

export function lighting(data, solar, weights, dark, phase = .5) {
  const {sky, temperature, intensity, clouds} = data;
  const {progress, twilight} = solar;
  const [winter,spring,summer,autumn] = weights;
  const step = clamp(progress)*4;
  const i = Math.min(3,Math.floor(step));
  const edge = Math.abs(twilight);
  const [top,bottom,level,rays] = solar.day ? blend(day[i],day[i+1],step-i)
    : blend(night, twilight < 0 ? day[0] : day[4], edge);
  const afterDark = solar.day ? 0 : 1-edge;
  const cold = clamp((15-temperature)/25);
  const warm = clamp((temperature-18)/17);
  const veil = sky === 'clear' ? .03 : sky === 'clouds' ? .16+.46*clouds
    : sky === 'fog' ? .96 : sky === 'overcast' ? .83 : .75+.22*intensity;
  const fog = sky === 'fog' ? .72 : (sky === 'snow' ? .47 : .3)*veil;
  const direct = rays*(1-veil)**2;
  const light = level*(1-.23*veil)*(dark ? .85 : 1) + .25*afterDark;
  const gold = clamp((1-Math.sin(progress*Math.PI))*(solar.day ? 1 : edge));
  const warmth = .32*gold+.09*warm+.05*autumn;
  const blue = .14*cold+.7*afterDark+.17*veil;
  const haze = (sky === 'rain' ? [144,163,181] : [201,217,228]).map(v => v*level);
  const zenith = mix(top,haze,veil*(1-.83*afterDark));
  const horizon = mix(bottom,haze,veil*(.78-.4*afterDark));
  const arc = solar.day ? progress : 1-progress;
  const altitude = Math.sin(progress*Math.PI);
  const breeze = clamp(Math.abs(data.wind));
  const moonlight = afterDark * (1-veil)**2;
  const illuminated = Math.sin(Math.PI * phase)**2;
  const lamp = light < .76;
  const snow = sky === 'snow' ? (.35+.65*intensity)*clamp((4-temperature)/7) : 0;
  return { lamp, snow, afterDark, vars:{
    zenith:rgb(zenith), horizon:rgb(horizon), haze:rgb(haze), fog:fog*(1-.46*afterDark),
    night:afterDark,
    steam:clamp((32-temperature)/35),
    'sun-pos':(37+26*arc)+'%', 'sun-top':(47-13*altitude)+'%',
    'moon-pos':(37+26*progress)+'%', 'moon-top':(47-13*altitude)+'%',
    'pendulum':(1.3+5.6*breeze)+'deg', 'gust-period':(10.5-4.5*breeze)+'s',
    'sway':(.3+1.5*breeze)+'deg', 'shade':direct*(.28*summer+.11*spring+.07*autumn),
    'sun-angle':(115+(arc-.5)*67)+'deg', 'moon-cast':moonlight*.29*illuminated,
    'beam-x':(50+(.5-arc)*24)+'%', 'page-period':(48-21*breeze)+'s',
    // The low sun throws a longer shadow away from the window. Diffuse
    // snow light survives a clouded sky even when direct rays disappear.
    'cast-x':(1-2*arc)*direct,
    'rim-light':direct*(.28+.64*gold),
    'snow-light':snow*(.38+.62*level),
    'lamp-weight':clamp(1.52-light),
    sunshine:direct, moonlight, 'star-light':afterDark*(1-veil)**3,
    'cloud-light':(.28+.65*veil)*(1-afterDark*.82),
    'cloud-speed':(110-82*Math.abs(data.wind))+'s',
    light, warmth, blue, gold, 'pet-light':.7+.3*light, 'outside':level*(1-.21*veil)+.28*afterDark,
    'leaf-hue':(-37*autumn-18*winter+9*spring+18*summer)+'deg',
    'leaf-chroma':1+.17*summer-.79*winter-.38*veil,
    'branch-hue':(-28*autumn+42*summer)+'deg',
    'branch-chroma':1+.25*autumn+.14*summer-.55*winter,
    'frost':clamp((-temperature-3)/14)*(.24+.65*veil),
    'heat':clamp((temperature-29)/10)*direct,
    'beam-angle':((.5-arc)*81)+'deg',
    'beam-length':.53+.74*gold+.4*moonlight*illuminated,
    'ray-color':rgb(mix([255,246,211],[255,174,79],gold)),
    'air':direct*(1-.54*veil),
  }};
}

// Stable across frame rates. Keep the last cover as colder weather clears,
// and let a warm shower wash it away more quickly.
export function settle(depth,target,temperature,rain,seconds) {
  const speed = target > depth ? 24 : (rain ? 7 : 18)+100*clamp((5-temperature)/10);
  return lerp(depth,target,1-Math.exp(-seconds/speed));
}
