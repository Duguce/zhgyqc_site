import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Group } from 'three';
import { bundle, exportModel } from './output.mjs';
import { inks } from '../model/palette.mjs';
import { occlusion } from '../model/occlusion.mjs';
import { body } from '../model/body.mjs';
import { finery } from '../model/finery.mjs';
import { sculpt } from '../model/sculpt.mjs';
import { bind } from '../model/rig.mjs';
import { face } from '../model/face.mjs';
import { paint } from '../model/paint.mjs';
import { ears, tail } from '../model/plumes.mjs';

const model = new Group();
model.name = 'Xiaoman';
for (const assemble of [body, finery, face, ears, tail, occlusion]) assemble(model);
for (const mesh of model.children) {
  for (const attr of Object.values(mesh.geometry.attributes)) {
    if (!attr.array.every(Number.isFinite)) throw Error('Invalid vertex in ' + mesh.name);
  }
}
// The live renderer drives the skeleton and morph targets without baked clips.
sculpt(bind(model));
await exportModel('models/xiaoman/companion.glb', model, paint);

const art = new URL('../../../assets/xiaoman/art/xiaoman.svg', import.meta.url);
await bundle('models/xiaoman/companion.js', 'build/companion.mjs', {
  define: { XIAOMAN_INKS: JSON.stringify(inks(await readFile(art, 'utf8'))) },
  entryPoints: [fileURLToPath(new URL('../renderer/live.js', import.meta.url))],
  legalComments: 'inline'
});
