export function pixelDifference(page, expected, png) {
  return page.evaluate(async sources => {
    const pixels = await Promise.all(sources.map(async src => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    }));
    const [a, b] = pixels;
    if (a.length !== b.length) return 1;
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i+1] - b[i+1]) + Math.abs(a[i+2] - b[i+2]) > 45) changed++;
    }
    return changed * 4 / a.length;
  }, [expected.toString('base64'), png.toString('base64')]);
}
