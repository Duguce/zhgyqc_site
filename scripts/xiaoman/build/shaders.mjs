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

// Scope this specialization to the pinned, read-only non-XR Nest viewer.
// The model authoring tools and the standalone companion keep stock Three.
// Neither the room nor its camera copies between GPU textures. The camera
// reads pixels directly, including asynchronous capture on WebGL2.
const copyMethods=['copyTextureToTexture','copyFramebufferToTexture'];
export function checkViewer(output){
  for(const name of copyMethods)if(output.includes(name))throw Error('Restore Three viewer API: '+name);
}

export function viewerCore(source){
  if(!source.includes("REVISION = '180'"))throw Error('Recheck Nest optimizations for the installed Three revision');
  // r180 puts each class method and its closing brace at one tab.
  return source.replace(/^\t(?:static )?(?:toJSON|fromJSON)\([^\n]*\) \{\n[\s\S]*?^\t\}$/gm,'');
}

export function viewerRenderer(source){
  const manager='new WebXRManager( _this, _gl )';
  if(!source.includes(manager))throw Error('Review Three WebGLRenderer adapter');
  // Renderer and PMREM still query the disabled XR state during regular
  // canvas draws. Leave the scene's own animation loop untouched.
  const canvas=source.replace(/^\t\tthis\.(\w+) = function [^\n]*\{\n[\s\S]*?^\t\t\};/gm,
    (method,name)=>copyMethods.includes(name)?'':method).replace(manager,`{
    enabled:false, isPresenting:false, getEnvironmentBlendMode(){return undefined},
    addEventListener(){}, removeEventListener(){}, setAnimationLoop(){}, dispose(){}
  }`);
  // Unreferenced shader strings can now be removed by esbuild. Keep all
  // Standard, Lambert, Basic, point, depth, shadow, sprite and probe passes.
  return compactShaders(canvas.replace(/^\t(?:(?:linedashed|meshmatcap|meshnormal|meshphong|meshtoon)_(?:vert|frag)|lights_(?:toon|phong)_(?:pars_)?fragment): [\w$]+,$/gm,''));
}
