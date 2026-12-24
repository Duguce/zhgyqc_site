import * as T from 'three';

// A thin column follows the room draft, widening as it cools. Expand the
// ribbon in view space so its edge cannot disappear when viewed sideways.
export function vapour(parent,x,y,z,height,smoke=false){
  const flow={value:new T.Vector4()};
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{flow},
    vertexShader:`
      uniform vec4 flow;
      varying vec2 v;
      void main(){
        v=uv;
        float u=uv.y,phase=flow.x-u*6.;
        vec3 p=vec3(u*u*(flow.y+.077*sin(phase)+.039*cos(2.2*phase)),u,.053*u*sin(phase*.72));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.x+=position.x*(.13+.94*u)*flow.w;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform vec4 flow;
      varying vec2 v;
      void main(){
        float u=v.y;
        float f=sin(flow.x*1.72-u*12.);
        float a=exp(-39.*pow(abs(v.x-.5+.13*f),2.));
        a+=.43*exp(-64.*pow(abs(v.x-.5-.18*f),2.));
        gl_FragColor=vec4(.82,.86,.91,flow.z*a*smoothstep(.0,.14,u)*(1.-smoothstep(.11,.98,u)));
        #include <colorspace_fragment>
      }`
  });
  const plume=new T.Mesh(new T.PlaneGeometry(1,1,1,32),mat);
  plume.name=smoke?'Incense':'Tea steam';
  plume.raycast=()=>{};
  plume.position.set(x,y,z);
  plume.scale.setScalar(height);
  plume.geometry.boundingSphere=new T.Sphere(new T.Vector3(0,.5,0),.93);
  parent.add(plume);
  return (t,e,heat=1,bloom=0)=>{
    const lift=smoke?1:1+.19*e.weights.x-.28*e.weights.z;
    const intensity=smoke?.115*(.8+.2*Math.sin(.76*t)):heat*lift*(.061+.064*e.cold)+.16*bloom;
    plume.visible=!e.paused&&intensity>.003;
    if(!smoke)plume.scale.y=height*lift*(.57+.43*heat);
    flow.value.set(t*(smoke?1.14:2.8),.23*e.gust,intensity*(e.night?.63:1),height*(smoke?.52:1.38));
  };
}
