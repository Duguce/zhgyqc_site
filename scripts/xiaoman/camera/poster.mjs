// Run with Hugo serving the site locally. Bake the exact resting pose for
// the wide view and devices without WebGL. Use the preflighted camera plate.
import {createRequire} from 'node:module';
import {writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:process.env.UI_CHANNEL});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await page.addInitScript(()=>{
    const width=Object.getOwnPropertyDescriptor(Element.prototype,'clientWidth');
    Object.defineProperty(HTMLCanvasElement.prototype,'clientWidth',{get(){
      return this.closest('.lens') ? 780 : width.get.call(this);
    }});
  });
  const port = process.env.XIAOMAN_PORT || 1313;
  await page.goto(`http://127.0.0.1:${port}/nest/?period=day&weather=clear&season=spring&theme=light#desk`);
  const canvas=page.locator('.lens.rendered canvas');
  await canvas.waitFor({timeout:12000});
  const url=await canvas.evaluate(c=>c.toDataURL());
  await writeFile(new URL('../../../assets/xiaoman/nest/art/qy35-rest.png',import.meta.url),
    Buffer.from(url.split(',')[1],'base64'));
} finally { await browser.close(); }
