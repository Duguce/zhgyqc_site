// This is the WebGL 2 profile for the room and hand-held camera only.
// Preserve skinning, morphs (including sampler2DArray), environment
// filtering, PCF shadows, depth passes and all driver-dependent branches.
const extensions=new Set([
  'USE_TRANSMISSION','USE_CLEARCOAT','USE_IRIDESCENCE','USE_ANISOTROPY',
  'USE_SHEEN','USE_DISPERSION','PHYSICAL','IOR','USE_SPECULAR',
  'USE_BATCHING','USE_BATCHING_COLOR','USE_LOGARITHMIC_DEPTH_BUFFER','USE_LIGHT_PROBES',
  'USE_CLEARCOATMAP','USE_CLEARCOAT_NORMALMAP','USE_CLEARCOAT_ROUGHNESSMAP',
  'USE_ANISOTROPYMAP','USE_SHEEN_COLORMAP','USE_SHEEN_ROUGHNESSMAP',
  'USE_IRIDESCENCEMAP','USE_IRIDESCENCE_THICKNESSMAP','USE_TRANSMISSIONMAP',
  'USE_SPECULAR_COLORMAP','USE_SPECULAR_INTENSITYMAP','USE_THICKNESSMAP',
  'DECODE_VIDEO_TEXTURE','DECODE_VIDEO_TEXTURE_EMISSIVE'
]);

// Match complete tests only. In particular an OR involving a disabled
// extension and a live feature must still reach the driver's preprocessor.
function disabled(line){
  const name=line.match(/^#ifdef\s+(\w+)$/)?.[1]??
    line.match(/^#if defined\( (\w+) \)$/)?.[1];
  return extensions.has(name)||
    /^#if (?:NUM_SPOT_LIGHT\w*|NUM_RECT_AREA_LIGHTS|NUM_CLIPPING_PLANES) > 0$/.test(line)||
    /^#if \( NUM_(?:SPOT|RECT_AREA)_LIGHTS > 0 \) && defined\( RE_Direct\w* \)$/.test(line);
}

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
    if(disabled(line)){skip=1;continue}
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
// Unused public utilities on classes that must otherwise stay live. Keep
// intersectObject, worldToLocal, and the orthographic view for the camera,
// which imports its engine from this bundle after the room is ready.
const methods=new Set(`
  clampScalar clampLength roundToZero manhattanDistanceTo rotateAround
  multiplyQuaternionsFlat rotateTowards slerpQuaternions multiplyVectors
  setFromColor randomDirection extractBasis transposeIntoArray transformUv
  setAxisAngleFromQuaternion setAxisAngleFromRotationMatrix setFromArray
  setFromCenterAndSize expandByVector containsBox getBoundingSphere getBoundingBox
  distanceSqToSegment makeBasis setPosition makeShear setFromVector3 reorder
  setRotationFromAxisAngle setRotationFromEuler setRotationFromMatrix
  setRotationFromQuaternion rotateOnWorldAxis translateX translateY translateZ
  getObjectById getWorldScale setFromPointsAndIndices setFromAttributeAndIndices
  getArea getMidpoint getPlane convertSRGBToLinear convertLinearToSRGB
  getHexString getStyle offsetHSL addColors lerpHSL copyAt copyArray
  setIndirect getIndirect clearGroups setFocalLength getFocalLength getEffectiveFOV
  getViewSize distanceToSphere projectPoint intersectLine intersectsLine
  updateArcLengths splineThru setFromXRController setColorName setStyle
`.trim().split(/\s+/));
const missing=new RegExp('\\.('+[...methods].join('|')+')\\b');
export function checkViewer(output){
  for(const name of copyMethods)if(output.includes(name))throw Error('Restore Three viewer API: '+name);
  const method=output.match(missing);
  if(method)throw Error('Restore Three viewer API: '+method[1]);
  const type=output.match(/this\.is(Mesh(?:Toon|Phong|Matcap|Normal|Physical)Material|BatchedMesh|(?:Spot|RectArea)Light|LightProbe|VideoTexture|Compressed(?:Array)?Texture|UniformsGroup)\b/);
  if(type)throw Error('Restore Three viewer feature: '+type[1]);
}

// Fail the build if a new author switches on a renderer pass which is
// absent from this profile. This check also covers the external camera rig.
export function checkPasses(source){
  const pass=source.match(/\b(?:VSMShadowMap|localClippingEnabled|clippingPlanes|logarithmicDepthBuffer|toneMapping|uniformsGroups|\w*KeyframeTrack|PropertyBinding|AnimationMixer|AnimationClip)\b/);
  if(pass)throw Error('Restore Three viewer pass: '+pass[0]);
}

export function viewerCore(source){
  if(!source.includes("REVISION = '180'"))throw Error('Recheck Nest optimizations for the installed Three revision');
  // r180 puts each class method and its closing brace at one tab.
  return source.replace(/^\t(?:static )?(\w+)\([^\n]*\) \{\n[\s\S]*?^\t\}$/gm,
    (body,name)=>methods.has(name)||name==='toJSON'||name==='fromJSON'?'':body)
    // The resident updates bones and morph weights directly. In r180
    // top-level prototype assignments keep the otherwise unused generic
    // track mixer in every build. Let esbuild drop these classes normally.
    .replace(/^(?:\w*KeyframeTrack\.prototype|PropertyBinding)\.[\w.]+ = [^;]*;/gm,'')
    // All palette strings come from palette.mjs (#rrggbb); make any new
    // CSS input an explicit error rather than silently changing its tint.
    .replace('Color.NAMES = _colorKeywords;','')
    .replace('this.setStyle( value );',`
      if(!/^#[a-f0-9]{6}$/i.test(value))throw Error('Expected #rrggbb: '+value);
      this.setHex(parseInt(value.slice(1),16));`);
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
  // Standard and Physical in r180 use the same shaders. Bind the stock
  // Standard uniforms without allocating the Physical extension tables.
  const standard=canvas
    .replace("MeshStandardMaterial: 'physical'", "MeshStandardMaterial: 'standard'")
    .replace(/^ShaderLib\.physical = \{[\s\S]*?^\};/m,'')
    .replace(/^\t(?:phong|toon|matcap|normal|dashed): \{[\s\S]*?^\t\},/gm,'')
    .replace(/\bmaterial\.isMesh(?:Toon|Phong|Matcap|Physical|Normal)Material\b/g,'false')
    .replace(/\btransmissiveObjects\.length > 0/g,'false')
    // Omit per-program defines, UV assignments and cache keys for the
    // Physical extension maps. Texture anisotropic filtering is independent.
    .replace(/\bparameters\.(?:clearcoat|sheen|anisotropy|iridescence|transmission|thickness|dispersion)\w*/g,'undefined')
    .replace(/^\t+(?:clearcoat|sheen|anisotropy|iridescence|transmission|thickness|dispersion)\w*:\s*HAS_.+$/gm,'')
    .replace(/\blight\.is(?:SpotLight|RectAreaLight|LightProbe)\b/g,'false')
    // Keep InstancedMesh for the RoomEnvironment reflection probe.
    .replace(/\bobject\.isBatchedMesh\b/g,'false');
  // Textures are decoded images, typed pixel arrays or render targets.
  // Retain float, half-float, depth, cube and array texture support.
  const textures=standard
    .replace(/\b(?:texture|texture\.image\[ 0 \])\.is(?:VideoTexture|CompressedTexture|CompressedArrayTexture)\b/g,'false')
    .replace(/^\t\tif \( p === RGB_S3TC_DXT1_Format[\s\S]*?(?=^\t\tif \( p === UnsignedInt248Type )/m,'');
  // PCFSoftShadowMap never asks for a variance blur target. The room
  // uses ordinary uniforms, no clipping planes and stock NoToneMapping.
  const passes=textures
    .replace('shadow.isPointLightShadow !== true && this.type === VSMShadowMap','false')
    .replace(/^\tconst shadowMaterialVertical = new ShaderMaterial\( \{[\s\S]*?^\tconst fullScreenMesh = new Mesh\( fullScreenTri, shadowMaterialVertical \);/m,'')
    .replaceAll('parameters.toneMapping !== NoToneMapping','false')
    .replace(/^\ttonemapping_pars_fragment: tonemapping_pars_fragment,/m,'')
    .replace('new WebGLUniformsGroups( _gl, info, capabilities, state )','{dispose(){}}')
    .replace('new WebGLClipping( properties )','{numPlanes:0,numIntersection:0,uniform:{value:null},init(){return false}}')
    .replaceAll('_clippingEnabled === true','false');
  // Unreferenced shader strings can now be removed by esbuild. Keep all
  // Standard, Lambert, Basic, point, depth, shadow, sprite and probe passes.
  return compactShaders(passes.replace(/^\t(?:(?:linedashed|meshmatcap|meshnormal|meshphong|meshtoon)_(?:vert|frag)|lights_(?:toon|phong)_(?:pars_)?fragment): [\w$]+,$/gm,''));
}
