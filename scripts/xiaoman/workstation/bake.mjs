// Optional art pipeline only. Run after npm ci with Playwright and sharp available,
// as for make browser-xiaoman. Hugo just publishes the lossless plates.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)('sharp');
const { chromium } = createRequire(import.meta.url)('playwright');
const { outputFiles } = await build({
  entryPoints:[fileURLToPath(new URL('workstation.mjs',import.meta.url))],
  format:'iife', globalName:'workstation', bundle:true, write:false
});
const browser = await chromium.launch({channel:process.env.UI_CHANNEL,args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage();
  await page.addScriptTag({content:outputFiles[0].text});
  const frames = await page.evaluate(()=>workstation.render());
  for (const [name,data] of Object.entries(frames)) {
    const url = new URL('../../../assets/xiaoman/nest/workstation/'+name+'.webp',import.meta.url);
    await sharp(Buffer.from(data,'base64')).webp({lossless:true,effort:6}).toFile(fileURLToPath(url));
  }
} finally {
  await browser.close();
}
