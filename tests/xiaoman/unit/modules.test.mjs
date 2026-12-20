import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

test('Companion imports follow layer boundaries and stay acyclic', () => {
  const root = resolve('assets/xiaoman');
  const allowed = {
    core: [], loading: [], input: ['core'], site: ['core','loading'], animation: ['core','input'],
    ui: ['animation'], runtime: ['core','loading','animation','site','input','ui'],
    nest: ['core','loading','animation','runtime','site'],
    studio: ['core','animation','runtime','ui','site','input']
  };
  const done = new Set();
  function visit(file, stack = []) {
    if (done.has(file)) return;
    const layer = file.split(sep)[0];
    assert.ok(!stack.includes(file), [...stack,file].join(' -> '));
    const source = readFileSync(join(root,file),'utf8');
    for (const [,spec] of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
      // Hugo resolves these shared modules from Qinglan's asset root.
      if (layer === 'nest' && ['js/weather/sky.mjs','js/weather/source.mjs'].includes(spec)) continue;
      const dep = relative(root,resolve(root,dirname(file),spec));
      assert.ok([layer,...allowed[layer]].includes(dep.split(sep)[0]), file+' -> '+dep);
      visit(dep,[...stack,file]);
    }
    done.add(file);
  }
  for (const file of readdirSync(root,{recursive:true})) if (/\.m?js$/.test(file)) visit(file);
});
