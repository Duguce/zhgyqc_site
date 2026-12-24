import { exportModel } from '../../build/output.mjs';
import { camera } from './model.mjs';

await exportModel('xiaoman/nest/rangefinder/qy35.glb', camera());
