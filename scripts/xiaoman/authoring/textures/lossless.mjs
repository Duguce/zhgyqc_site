// Keep the RGB bytes identical for both colour artwork and linear normal maps.
// WebP encoding runs only when the artist rebuilds the assets, never in Hugo.
import sharp from 'sharp';
export {sharp};
export async function lossless(width,height,sample){
  const pixels=Buffer.alloc(width*height*3);
  let offset=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const rgb=sample(x,y);
    for(let c=0;c<3;c++)pixels[offset++]=Math.round(Math.min(255,Math.max(0,rgb[c])));
  }
  const encoded=await sharp(pixels,{raw:{width,height,channels:3}})
    .webp({lossless:true,effort:5}).toBuffer();
  if(!(await sharp(encoded).raw().toBuffer()).equals(pixels))throw Error('Texture changed during encoding');
  return encoded;
}
