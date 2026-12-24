// The Nest uses Standard, Lambert, Basic, Shadow and Sprite materials. Only
// specialise the Nest bundle. Preserve skinning, morphs, environment
// filtering, shadow/depth passes and all driver-dependent branches.
const extensions=new Set([
  'USE_TRANSMISSION','USE_CLEARCOAT','USE_IRIDESCENCE','USE_ANISOTROPY',
  'USE_SHEEN','USE_DISPERSION'
]);

function compact(source){
  const lines=[];
  let skip=0;
  for(const raw of source.split('\n')){
    const line=raw.trim();
    if(skip){
      if(/^#if/.test(line))skip++;
      if(/^#endif/.test(line))skip--;
      if(skip===1&&/^#el/.test(line)){lines.push('#if 0',line);skip=0}
      continue;
    }
    const feature=line.match(/^#ifdef\s+(\w+)$/)?.[1];
    if(extensions.has(feature)){skip=1;continue}
    lines.push(line.startsWith('#')?line:line.replace(/ *([,;(){}]) */g,'$1'));
  }
  if(skip)throw Error('Incomplete Three shader chunk');
  return lines.join('\n');
}

export function compactShaders(source){
  return source.replace(/^((?:var|const) [\w$]+ = )(".*\\n.*");$/gm,(line,prefix,json)=>{
    const glsl=JSON.parse(json);
    if(!glsl.includes('#')&&!glsl.includes(';'))return line;
    return prefix+JSON.stringify(compact(glsl))+';';
  });
}
