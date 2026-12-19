import {sampler} from './metering.mjs';

// Standard preserves the calibrated negative. Profiles use a hue-preserving
// luminance curve and very small shadow/highlight splits in display RGB.
export const stocks=['Standard','Porcelain','Amber','Mist','Nocturne','Monochrome'];
export function recipe({film=0,grain=false,period,lit,exposure}) {
  return [film,grain ? .005+.003*Math.log2(Math.max(100,exposure.iso)/100) : 0,
    exposure?.bias!=null ? 0 : period==='night' ? lit ? -.026 : .018 : lit ? -.012 : 0];
}

const shader=`#version 300 es
precision highp float;
uniform highp sampler2D source;
uniform vec3 settings;
uniform vec4 sensor;
out vec4 pixel;
void main(){
  vec3 c=texelFetch(source,ivec2(gl_FragCoord.xy),0).rgb;
  if(sensor.x>0.){
    vec2 uv=gl_FragCoord.xy/vec2(750.,500.)-1.;
    float rr=dot(uv,uv*vec2(.6923,.3077));
    vec3 balance=vec3(1.+sensor.y,1.,1.+sensor.z);
    balance/=dot(balance,vec3(.2126,.7152,.0722));
    c*=sensor.x*balance*(1.-sensor.w*rr*rr);
    // Compress the brightest channel and scale the others with it. This
    // keeps a warm lamp coloured instead of clipping its red edge to white.
    float peak=max(max(c.r,c.g),c.b);
    float excess=max(peak-.88,0.);
    c*=(min(peak,.88)+excess*inversesqrt(1.+69.4444*excess*excess))/max(.00001,peak);
    c=floor(c*255.+.5)/255.;
  }
  int stock=int(settings.x);
  if(stock>0){
    float y=dot(c,vec3(.2126,.7152,.0722));
    float mids=4.*y*(1.-y);
    vec3 low=vec3(0.),high=low;
    float saturation=1., contrast=0., lift=0., bias=0.;
    if(stock==1){
      saturation=.81; lift=.032; bias=.042;
      low=vec3(-.012,.008,.026); high=vec3(.014,.009,-.009);
    }else if(stock==2){
      saturation=.97; contrast=.08; lift=.015;
      low=vec3(.02,-.006,-.014); high=vec3(.071,.018,-.052);
    }else if(stock==3){
      saturation=.73; lift=.054; contrast=-.045;
      low=vec3(-.04,.017,.043); high=vec3(-.018,.013,.021);
    }else if(stock==4){
      saturation=.94; contrast=.19; lift=.006;
      low=vec3(-.054,-.005,.087); high=vec3(.064,.013,-.046);
    }else{
      y=dot(c,vec3(.27,.64,.09)); saturation=0.; contrast=.22; lift=.014;
    }
    vec3 tint=mix(low,high,smoothstep(.18,.89,y));
    if(stock!=5) tint+=settings.z*vec3(1.,.06,-1.);
    c=mix(vec3(y),c,saturation)+lift*(1.-y)+mids*(tint+bias+contrast*(y-.5));
    // Smooth shoulder, leaving saturated colours room to roll off.
    vec3 top=max(c-.87,0.);
    c=min(c,vec3(.87))+top/(1.+top*2.25);
  }
  if(settings.y>0.){
    vec3 p=fract(gl_FragCoord.xyx*vec3(.1031,.103,.0973));
    p+=dot(p,p.yzx+33.33);
    float noise=fract((p.x+p.y)*p.z)-.5;
    c+=settings.y*noise*(1.-pow(abs(clamp(c.g,0.,1.)*2.-1.),2.));
  }
  pixel=vec4(c,1.);
}`;

function processor() {
  const output=document.createElement('canvas');
  output.width=1500; output.height=1000;
  const gl=output.getContext('webgl2',{alpha:false,antialias:false,depth:false});
  if (!gl) return;
  output.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    processFrame=null;
  });
  const program=gl.createProgram();
  function attach(type,code) {
    const part=gl.createShader(type);
    gl.shaderSource(part,code);
    gl.compileShader(part);
    gl.attachShader(program,part);
    gl.deleteShader(part);
  }
  attach(gl.VERTEX_SHADER,`#version 300 es
    void main(){
      vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(p,0.,1.);
    }`);
  attach(gl.FRAGMENT_SHADER,shader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const params=gl.getUniformLocation(program,'settings');
  const optics=gl.getUniformLocation(program,'sensor');
  const input=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,input);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,1500,1000);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.disable(gl.DITHER);
  const readLight=sampler(gl,input);
  return (source,options)=>{
    if (gl.isContextLost()) return source;
    gl.uniform3fv(params,recipe(options));
    const s=options.sensor;
    if (s) gl.uniform4f(optics,Math.sqrt(Math.min(4,Math.max(.06,s.gain))),s.red,s.blue,.012+.058*(2/s.f)**2);
    else gl.uniform4f(optics,0,0,0,0);
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);
    if (options.meter) readLight(options);
    gl.drawArrays(gl.TRIANGLES,0,3);
    return output;
  };
}

// Callers consume the result synchronously. The original is never overwritten.
let processFrame;
export function grade(source,options) {
  if (!options.sensor && !options.film && !options.grain) return source;
  processFrame ??= processor();
  return processFrame?.(source,options) || source;
}
