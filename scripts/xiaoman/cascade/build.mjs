import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {bundle} from '../output.mjs';
import {inks} from '../model/palette.mjs';
import './bake.mjs';

const svg=await readFile(new URL('../../../assets/xiaoman/art/xiaoman.svg',import.meta.url),'utf8');
await bundle('models/xiaoman/cascade.js','cascade/build.mjs',{
  define:{PREVIEW:'true',XIAOMAN_INKS:JSON.stringify(inks(svg))},
  entryPoints:[fileURLToPath(new URL('./world.js',import.meta.url))]
});
