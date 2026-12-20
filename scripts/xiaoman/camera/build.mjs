import { fileURLToPath } from 'node:url';
import { bundle, exportModel } from '../output.mjs';
import { camera } from './model.mjs';

await bundle('vendor/three-rangefinder.js', 'camera/build.mjs', {
  stdin: {
    contents: `export { WebGLRenderer, Scene, OrthographicCamera, ShaderMaterial, CanvasTexture,
      Vector3, Vector4, Raycaster } from 'three';
      export { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';`,
    resolveDir: fileURLToPath(new URL('.', import.meta.url))
  }
});
await exportModel('xiaoman/nest/rangefinder/qy35.glb', camera());
