// Keep the original seed and byte order in R for water, stars and fog.
// G holds six periodic octaves. Generate once at load, never in the frame
// loop. The CPU can sample the same cloud at the sun without a GPU readback.
export function noiseField(rand){
  const data=new Uint8Array(256*256*2);
  for(let i=0;i<data.length;i+=2)data[i]=rand()*256;
  const fade=t=>t*t*(3-2*t);
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    let sum=0,weight=.5;
    for(let step=32;step;step>>=1){
      const a=x&-step,b=y&-step,c=(a+step)&255,d=(b+step)&255;
      const u=fade((x-a)/step),v=fade((y-b)/step);
      const top=data[512*b+2*a]*(1-u)+data[512*b+2*c]*u;
      const bottom=data[512*d+2*a]*(1-u)+data[512*d+2*c]*u;
      sum+=weight*((1-v)*top+v*bottom-127.5);
      weight*=.56;
    }
    data[512*y+2*x+1]=Math.max(0,Math.min(255,128+sum));
  }
  return data;
}

export function vapourAt(data,u,v){
  const x=u*256-.5,y=v*256-.5;
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j;
  const left=2*(i&255)+1,right=2*((i+1)&255)+1;
  const top=512*(j&255),bottom=512*((j+1)&255);
  return ((data[top+left]*(1-a)+data[top+right]*a)*(1-b)
    +(data[bottom+left]*(1-a)+data[bottom+right]*a)*b)/255;
}
