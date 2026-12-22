import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {bundle} from '../output.mjs';
import {inks} from '../model/palette.mjs';
if(!process.argv.includes('--code-only'))await import('./bake.mjs');

const svg=await readFile(new URL('../../../assets/xiaoman/art/xiaoman.svg',import.meta.url),'utf8');
await bundle('models/xiaoman/cascade.js','nest/build.mjs',{
  // Strip authoring comments and indentation in multiline shader strings.
  plugins:[{name:"compact-shaders",setup(build){
    // Three publishes the GLSL chunks as quoted, tab-indented strings.
    // Preserve line boundaries for includes, pragmas and driver diagnostics.
    build.onLoad({filter:/\/three\/build\/three\.module\.js$/},async ({path})=>({
      contents:(await readFile(path,'utf8')).replace(/^((?:var|const) [\w$]+ = )(".*\\n.*");$/gm,(line,prefix,json)=>{
        const glsl=JSON.parse(json);
        if(!glsl.includes('#')&&!glsl.includes(';'))return line;
        const compact=glsl.split('\n').map(row=>row.trim().startsWith("#")?row.trim():row.trim().replace(/ *([,;(){}]) */g,'$1')).join('\n');
        return prefix+JSON.stringify(compact)+';';
      })
    }));
    build.onLoad({filter:/\/scripts\/xiaoman\/(nest|renderer)\/.*\.js$/},async ({path})=>({
      contents:(await readFile(path,"utf8")).replace(/^[ \t]*\/\/[^\n]*\n/gm,"").replace(/^[ \t]+/gm,"")
    }));
  }}],
  define:{PREVIEW:'true',XIAOMAN_INKS:JSON.stringify(inks(svg))},
  entryPoints:[fileURLToPath(new URL('./world.js',import.meta.url))]
});
