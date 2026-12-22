// Apparent solar longitude, low-order equation of centre. A term begins
// on the civil day of the crossing at the lodge, including across 360°.
// https://www.hko.gov.hk/en/gts/time/24solarterms.htm
export const terms='chunfen qingming guyu lixia xiaoman mangzhong xiazhi xiaoshu dashu liqiu chushu bailu qiufen hanlu shuangjiang lidong xiaoxue daxue dongzhi xiaohan dahan lichun yushui jingzhe'.split(' ');
export function solarTerm(ms,offset=28800){
  const day=Math.floor((ms/1000+offset)/86400);
  const t=(day+.5-offset/86400-10957)/36525;
  const a=Math.PI/180;
  const m=(357.52911+t*(35999.05029-.0001537*t))*a;
  const lon=280.46646+t*(36000.76983+.0003032*t)
    +(1.914602-t*(.004817+.000014*t))*Math.sin(m)
    +(.019993-.000101*t)*Math.sin(2*m)+.000289*Math.sin(3*m)
    -.00569-.00478*Math.sin(a*(125.04-1934.136*t));
  return terms[Math.floor(((lon%360+360)%360)/15)];
}

// Buds, full leaf, russet, rime. Values change the existing seasonal
// mixture, leaving live temperature and precipitation authoritative.
const growth=[
  [.56,0,0,0],[.69,.1,0,0],[.81,.19,0,0],[.54,.42,0,0],
  [.37,.62,0,0],[.21,.79,0,0],[.07,1,0,0],[0,.93,0,0],
  [0,.86,.04,0],[0,.7,.12,0],[0,.48,.25,0],[0,.26,.43,0],
  [0,.13,.57,0],[0,.06,.76,.05],[0,0,1,.24],[0,0,.56,.36],
  [0,0,.31,.51],[0,0,.15,.72],[0,0,.07,.83],[0,0,0,.98],
  [.03,0,0,1],[.23,0,0,.48],[.32,0,0,.25],[.43,0,0,.07]
];
export function phenology(term){
  return growth[terms.indexOf(term)];
}
