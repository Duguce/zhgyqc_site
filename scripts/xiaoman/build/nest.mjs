import {viewerCore,viewerRenderer,checkViewer,checkPasses} from './shaders.mjs';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {bundle} from './output.mjs';
import {inks} from '../model/palette.mjs';
if(!process.argv.includes('--code-only'))await import('../authoring/bake.mjs');

// Only compact loading metadata enters JS. Paths and image processing stay in Hugo.
const {room}=JSON.parse(await readFile(new URL('../assets.json',import.meta.url)));
const scene=room.filter(item=>item.phase==='scene');
const svg=await readFile(new URL('../../../assets/xiaoman/art/xiaoman.svg',import.meta.url),'utf8');
const camera=await readFile(new URL('../../../assets/xiaoman/nest/rangefinder/render.js',import.meta.url),'utf8');
checkViewer(camera);
checkPasses(camera);
await bundle('models/xiaoman/cascade.js','build/nest.mjs',{
  // Strip authoring comments and indentation in multiline shader strings.
  plugins:[{name:"compact-shaders",setup(build){
    build.onEnd(result=>{if(!result.errors.length)checkViewer(result.outputFiles[0].text)});
    build.onLoad({filter:/\/three\/build\/three\.core\.js$/},async ({path})=>({
      contents:viewerCore(await readFile(path,'utf8'))
    }));
    // Three publishes the GLSL chunks as quoted, tab-indented strings.
    // Preserve line boundaries for includes, pragmas and driver diagnostics.
    build.onLoad({filter:/\/three\/build\/three\.module\.js$/},async ({path})=>({
      contents:viewerRenderer(await readFile(path,'utf8'))
    }));
    build.onLoad({filter:/\/scripts\/xiaoman\/(nest|renderer)\/.*\.js$/},async ({path})=>{
      const contents=(await readFile(path,"utf8")).replace(/^[ \t]*\/\/[^\n]*\n/gm,"").replace(/^[ \t]+/gm,"");
      checkPasses(contents);
      return {contents};
    });
  }}],
  define:{
    ROOM_ASSETS:JSON.stringify(scene.map(({key,kind})=>[key,kind])),
    ROOM_RELIEFS:JSON.stringify(scene.filter(item=>item.relief).map(item=>item.key)),
    PREVIEW:'true',XIAOMAN_INKS:JSON.stringify(inks(svg))},
  entryPoints:[fileURLToPath(new URL('../nest/world.js',import.meta.url))]
});
