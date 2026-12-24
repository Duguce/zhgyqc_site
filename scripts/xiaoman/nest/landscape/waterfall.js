import {noiseField} from './vapour.js';
import * as T from 'three';
import {stands,canopy} from './canopy.js';
import {airPath,clouds} from './scattering.js';
import {sin,mesh,random} from '../core/studio.js';

// A small, tileable noise field shared by the fast strands and drifting
// spray. Mipmapping lets them merge naturally in the distant window view.
export function turbulence(){
  const rand=random(108);
  const map=new T.DataTexture(noiseField(rand),256,256,T.RGFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return map;
}

export function waterfall(parent,plate,landscape){
  const prism={value:0},gust={value:0},runoff={value:0},time={value:0},frost={value:0},shade={value:0},haze={value:0};
  const flow=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{...landscape,lowSky:{value:parent.fog.color},prism,gust,runoff,time,frost,shade,haze,plate:{value:plate}},
    vertexShader:stands+airPath+`varying vec2 v; varying vec3 place;
      void main(){place=(modelMatrix*vec4(position,1.)).xyz;stand=woodland(place);air=pathTo(place);v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:canopy+clouds+`varying vec2 air; uniform sampler2D plate; uniform vec3 lowSky; uniform float prism,gust,runoff,time,frost,shade,haze; varying vec2 v;
      float noiseAt(vec2 p){return texture2D(grain,p).r-.5;}
      // Advect two overlapping samples of the water. Each fades out
      // before wrapping, so the rock shelf and the river lip stay fixed.
      vec3 current(vec3 base,float drop,vec2 dx,vec2 dy){
        const float shelf=.294;
        float lower=smoothstep(.28,.32,drop);
        float x=v.x-.5;
        float width=.045+.024*smoothstep(.31,.62,drop)+.006*runoff;
        float mask=(1.-smoothstep(width,width+.012,abs(x)))*smoothstep(0.,.018,drop);
        mask*=smoothstep(.043,.38,base.b)*smoothstep(-.018,.05,base.b-base.r);
        // The plate spans 23 metres. Integrate flight time separately
        // for each drop, allowing for a small initial spill velocity.
        float h=max(drop-shelf*step(shelf,drop),0.);
        float flight=2.165*(sqrt(min(drop,shelf)+.004)+sqrt(max(drop-shelf,0.)+.004)-.1265);
        float velocity=.924*sqrt(h+.004);
        float drift=gust*h*(.011+.004*sin(2.7*time-7.*flight));
        float lane=(x-drift)/(1.+.23*lower+.076*runoff);
        float eddy=noiseAt(vec2(lane*.51,flight*.067-time*.054));
        // Two protruding stones split the sheet. The lanes rejoin below the lip.
        float fork=lane-mix(-.014,.019,lower);
        float fanOut=exp(-abs(fork)*102.-h*19.);
        vec2 path=vec2(lane+(.003+.016*h)*eddy-.012*fanOut*tanh(fork*224.),flight-time);
        mask*=1.-fanOut;
        float ribbon=noiseAt(path*vec2(1.45,.095));
        float thread=noiseAt(path*vec2(3.1,.22));
        float a=fract(time*4.+eddy*.12+2.*lane);
        float b=fract(a+.5);
        float reach=min(.085,min(h,abs(drop-shelf)))*smoothstep(.02,.08,h);
        vec2 travel=vec2(.0025*eddy,min(.25*velocity,reach));
        vec3 first=textureGrad(plate,v+(a-.5)*travel,dx,dy).rgb;
        vec3 second=textureGrad(plate,v+(b-.5)*travel,dx,dy).rgb;
        vec3 moving=mix(first,second,abs(2.*a-1.));
        vec3 col=mix(base,moving,.72*mask);
        col*=1.+mask*(ribbon*.66+thread*.34+eddy*.22);
        // At high discharge, aerated strands fill the dark gaps below
        // the lip. Hold the rim and the two split points on the rock.
        float white=mask*runoff*smoothstep(.008,.11,h)*smoothstep(-.22,.32,ribbon+.52*eddy);
        col=mix(col,vec3(.66,.79,.88),white*.31);
        // Fine spray spreads sideways where the upper fall breaks.
        vec2 impact=vec2(x-.005*gust,(drop-.293)*1.95);
        impact/=1.+.21*runoff+.055*sin(time*4.3+eddy);
        // The streams hit either side of the central rock, then break into
        // two plumes. Fall time drives the pulses, including during frost.
        vec2 jet=vec2(abs(impact.x)-.028,impact.y+.017);
        jet.y+=.006*sin(8.*(time-flight)+sign(impact.x));
        float splash=1.-smoothstep(.004,.035,length(jet)+.012*thread);
        float plume=1.-smoothstep(.009,.077,length(impact)+.016*eddy);
        // Fast fine spray drifts sideways after striking the shelf.
        // Integrate wind once, so a gust late in a visit doesn't move
        // the spray by an amount proportional to the whole session.
        vec2 driftUV=impact*vec2(1.7,1.)-vec2(.91*advection,-.088*time);
        float flecks=smoothstep(.17,.43,noiseAt(driftUV));
        plume=max(plume,splash)*(.89+.32*flecks);
        col+=vec3(.23,.26,.28)*splash*(.29+flecks)*(.64+.36*runoff);
        float spray=noiseAt(impact*vec2(.62,.54)+vec2(-time*.022,time*.071));
        col=mix(col,vec3(.84,.92,1.),plume*(.24+.23*spray+.17*runoff));
        // Backwash curls upwind from the shelf. Leave a running channel
        // through the frozen margins of the two drops.
        vec2 fan=impact-vec2(.024*gust,-.017+.014*spray);
        float foam=1.-smoothstep(.032,.089,length(fan*vec2(.83,1.71))+.019*eddy);
        col=mix(col,vec3(.74,.86,.93),foam*(.17+.19*runoff+.16*flecks));
        // A faint arc only in backlit spray, never across the cliff.
        vec2 arc=impact-vec2(-.017,.048);
        float band=(length(arc)-.066)*135.;
        vec3 bow=vec3(1.,.73,.49)-abs(band-vec3(.46,0.,-.46));
        col+=max(bow,vec3(0.))*plume*.126*prism*smoothstep(.58,.97,normalize(cameraPosition-place).z);
        float margin=smoothstep(.008,.049,abs(x)+.006*noiseAt(v*2.4));
        return mix(col,mix(base,vec3(.74,.83,.89),mask*.69),frost*margin);
      }
      void main(){
        vec4 pixel=texture2D(plate,v,-.32);
        vec2 dx=dFdx(v),dy=dFdy(v);
        vec3 col=landscape(pixel.rgb,1.-.78*smoothstep(.69,.836,v.y));
        float drop=.719-v.y;
        float bank=abs(v.x-.5);
        if(bank<.09){
          if(drop>0.&&v.y>.206)col=current(col,drop,dx,dy);
          // Water shallows upstream and picks up highlights as it crests.
          float edge=v.x-.5+.06*drop;
          float s=noiseAt(vec2(edge*2.3,drop*.8));
          float bed=1.-smoothstep(.027,.046,abs(edge)+.012*s);
          float stream=bed*(1.-smoothstep(.001,.008,abs(drop)));
          float ripple=noiseAt(vec2(edge*1.35,drop*4.-.12*time));
          col=mix(col,vec3(.42,.61,.66)+ripple*.31+s*.21,stream*.63);
          col+=stream*smoothstep(.11,.38,ripple)*.39;
          float soak=smoothstep(.08,.39,noiseAt(vec2(v.x*3.,v.y*.13)));
          soak*=smoothstep(.044,.06,bank)*(1.-smoothstep(.063,.09,bank))*smoothstep(0.,.055,drop);
          col=col*(1.-soak*.35)+vec3(.08,.12,.14)*soak*(.45+noiseAt(v*2.-vec2(0.,time*-.11)));
        }
        // Keep the sunlit ridge clear. Scatter light in the spray at the
        // foot of the falls rather than lifting every shadow equally.
        float pool=1.-smoothstep(.01,.24,v.y);
        // Distort the reflection below the still-water line independently
        // of the moving sheet. No duplicate falling stream in the basin.
        if(v.y<.214&&bank<.18){
          float ripple=noiseAt(vec2(v.x*.54,v.y*3.8+.087*time));
          vec2 reflected=vec2(v.x+.026*ripple,.412-v.y+.003*ripple);
          vec3 reflection=textureGrad(plate,reflected,dx*2.,dy*2.).rgb;
          float wet=(1.-smoothstep(.08,.18,bank))*(1.-smoothstep(.194,.214,v.y));
          col=mix(col,vec3(.083,.173,.18)+reflection*(.15+.18*ripple),wet);
          // The second cascade hits a shallow shelf. Let the white water
          // disperse outwards before it meets the horizontal pool.
          float wash=length(vec2(bank,3.2*(v.y-.206)))+.024*ripple;
          float churn=1.-smoothstep(.018,.083+.019*runoff,wash);
          col=mix(col,vec3(.67,.79,.82),churn*(.45+.54*ripple)*(1.-smoothstep(.206,.214,v.y)));
        }
        vec2 eddy=v-vec2(.5+.023*gust,.426);
        float vapour=layer(eddy*vec2(41.,82.)-vec2(advection*.8,.31*time));
        float curtain=1.-smoothstep(.028,.146,length(eddy*vec2(.89,2.1))-.031*vapour);
        col=mix(col,vec3(.72,.83,.9),curtain*(.086+.087*runoff+.121*vapour));
        col*=vec3(1.09,1.10,1.12);
        float sunlight=clamp(conditions.x+.83*shade,0.,1.);
        col*=mix(vec3(.51,.59,.69),vec3(1.02),sunlight);
        col*=1.-.19*conditions.z;
        col=mix(col,vec3(.51,.66,.81),haze+.28*pool);
        float coverage=smoothstep(.0,.068,min(v.x,1.-v.x));
        col*=mix(vec3(1.),vec3(.105,.195,.37),shade);
        // The shelf is recessed behind the pines. Keep the white water
        // bright, with scattering concentrated in the shadowed ravine.
        float hollow=smoothstep(.02,.29,abs(v.x-.5));
        col=mix(col,lowSky,air.x*(.065+.15*hollow+.11*pool)*(1.-haze));
        if(v.y<.24){
          float wave=stratus(place);
          col=mix(seaLight(wave),col,smoothstep(.055,.207,v.y-.04*wave));
        }
        gl_FragColor=vec4(col,pixel.a*coverage);
        #include <colorspace_fragment>
      }`
  });
  const terrain=new T.PlaneGeometry(23,23,96,40);
  const {position,uv}=terrain.attributes;
  for(let i=0;i<uv.count;i++){
    const x=position.getX(i),v=uv.getY(i),a=Math.abs(x);
    // Keep the trees upright. Only extend the base below the mist.
    position.setY(i,position.getY(i)-10*(1-T.MathUtils.smoothstep(v,0,.035)));
    position.setZ(i,.48*sin(x*.51+v)*T.MathUtils.smoothstep(a,2,8));
  }
  const ridge=mesh(parent,terrain,flow,3.44,.35,-29);
  ridge.renderOrder=-3;
  // The back edge meets the falling sheet. Fade the shallows into the
  // same low cloud that hides the lower gorge, including at oblique angles.
  const basin=mesh(parent,new T.PlaneGeometry(11,6),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:flow.uniforms,
    vertexShader:`varying vec2 v;
      void main(){v=position.xy-vec2(0.,3.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform sampler2D grain;
      uniform vec3 lowSky;
      uniform vec4 conditions;
      uniform float time,runoff,shade,haze,frost;
      void main(){
        float n=texture2D(grain,v*.023+vec2(.0,.014*time)).r-.5;
        float r=length(v*vec2(.8,1.))+.18*n;
        float ripples=.71*sin(17.*r-time*5.7)+.37*sin(10.*r+1.3*v.x-time*4.6);
        ripples*=1.-smoothstep(.3,2.9,fwidth(r)*17.);
        // Stagger small rain rings. Above one cell per pixel the surface
        // reads as a sheen rather than flickering sub-pixel highlights.
        if(conditions.z>.001){
          vec2 p=v*1.37;
          vec2 seed=textureLod(grain,(floor(p)+.5)/256.,0.).rg;
          float age=fract(time*1.38+seed.r);
          float ring=abs(length(fract(p)-.5+(seed-.5)*.24)-.37*age);
          float span=fwidth(p.y);
          ripples+=conditions.z*(1.-age)*(1.-smoothstep(.04,.51,span))*(1.-smoothstep(.0,.046+span,ring))*3.;
        }
        float foam=(1.-smoothstep(.3,2.4,r-runoff*.38))*(.73+n*.64);
        float stream=v.x+.53*sin(1.17*v.y+.24*time)+.48*n;
        float flow=texture2D(grain,vec2(stream*.21,v.y*.032+.036*time)).r;
        float wake=(1.-smoothstep(.18,1.39,abs(stream)))*smoothstep(.6,2.3,r);
        foam+=wake*(.061+.23*smoothstep(.49,.92,flow))*(1.-frost);
        ripples*=1.-.84*frost;
        vec3 c=mix(vec3(.034,.127,.133),lowSky,.23+.25*n+.075*ripples);
        c=mix(c,vec3(.72,.86,.89),max(min(1.,foam),frost*smoothstep(2.6,4.,r)));
        c*=mix(vec3(1.),vec3(.12,.22,.39),shade);
        float alpha=(1.-smoothstep(1.6,4.4,r+.5*n))*smoothstep(0.,.34,-v.y);
        gl_FragColor=vec4(c,alpha*(.84-haze));
        #include <colorspace_fragment>
      }`
  }),3.44,-6.42,-26);
  basin.rotation.x=-Math.PI/2;
  basin.renderOrder=-2.9;
  return (dt,env)=>{
    const a=1-Math.exp(-dt*2.7);
    gust.value+=((env.gust??env.wind)-gust.value)*a;
    const volume=.69*env.weights.z+.35*env.weights.y*T.MathUtils.smoothstep(env.temp,-2,8);
    runoff.value+=(volume+(1-volume)*(env.sky==='Rain'?env.intensity:0)-runoff.value)*a;
    frost.value+=(T.MathUtils.clamp((-env.temp-3)/18,0,.85)-frost.value)*a;
    const light=env.night?0:env.daylight.bounce.value.x*T.MathUtils.smoothstep(Math.abs(env.sun-.5),.09,.31);
    prism.value+=(light*(1-env.cloudShadow)-prism.value)*a;
    if(!env.paused)time.value+=dt*(1-.38*frost.value)*(.94+.18*runoff.value);
    shade.value+=(+env.night-shade.value)*a;
    haze.value+=((env.sky==='Fog'?.56:.006+.085*env.cloud)-haze.value)*a;
  };
}
