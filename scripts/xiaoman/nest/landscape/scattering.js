import {cloudField} from './bedrock.js';

// Integrate a shallow, humid layer over the sight line. Unlike view Z,
// the path length stays the same when the camera pans past a ridge.
// Evaluate at vertices: no depth target, blur pass or extra noise reads.
export const airPath=`
  uniform float humidity;
  varying vec2 air;
  float vapour(float y){return 1.-smoothstep(-3.,9.,y);}
  vec2 pathTo(vec3 p){
    float range=length(p-cameraPosition);
    float layer=(vapour(cameraPosition.y)+4.*vapour(.5*(p.y+cameraPosition.y))+vapour(p.y))/6.;
    float d=max(0.,range-5.);
    float tau=d*(.0035+.0057*layer+.008*humidity)+.00049*humidity*d*d;
    // The first bend rises out of suspended spray. Only the far bank
    // scatters this light, keeping the near silhouette and the guide crisp.
    float spray=(1.-smoothstep(-11.,-5.,cameraPosition.z))*
      (1.-smoothstep(1.7,4.3,cameraPosition.y))*smoothstep(8.,27.,range);
    // A second, drier layer separates the high ridges behind the gorge.
    tau+=smoothstep(14.,64.,range)*(.049+.086*humidity)*layer;
    tau+=smoothstep(24.,78.,range)*(.084+.12*humidity)*(1.-.62*layer);
    tau+=smoothstep(13.,43.,range)*(.074+.099*layer+.047*vapour(p.y));
    // A damp belt between shoulders leaves the high pines silhouetted
    // against the sky while the low, receding feet lose contrast first.
    float hollow=smoothstep(7.,34.,range)*vapour(p.y)*(1.-smoothstep(-6.,-1.,-p.y)*.22);
    tau+=hollow*(.084+.09*humidity)*(1.-.47*humidity);
    tau+=spray*(.061+.083*humidity)*layer;
    return vec2(1.-exp(-tau),layer);
  }
`;

export const clouds='varying vec3 place;\n'+cloudField;
