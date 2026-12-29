import { moonPath } from 'js/weather/sky.mjs';

// Pine, deciduous foliage, blossom/seed, atmosphere, sun. Ordered from 立春.
// Keep the same valley in every plate so the eye can follow seasonal changes.
const palette = [
  '567071 92a88f f3e1d2 c5d1dd ee966c',
  '50756b 89ae88 f1cc9d acc7ca d69269',
  '486d5c 98b585 d88487 a3baba faac7d',
  '568171 acc58d df9a9c b7d3d5 f5a17d',
  '41786e 97b38a f1c6b0 a8c2c5 d68868',
  '387263 9ab670 ce6b83 a5ccca ec9154',
  '346b5c 85aa60 e65f43 9bc5dc ee9953',
  '316a60 90b078 d6b358 a3d3d6 efa866',
  '3a745d 91ac55 ccb14f a7d2c8 ef9d5a',
  '295f55 79ad6a ed9ea7 94c9da f4b457',
  '336651 80ab69 f5d985 90b9c9 ed914b',
  '265652 6c9e5a da8b8f 7ca9c1 f58442',
  '546e49 94a556 cda853 abc4c9 e5804e',
  '596849 c19c48 b96c39 c6cbbb ec8d52',
  '656b52 c59449 bd542a d2c5a7 e6734a',
  '595b49 d89845 b64329 d6c3ab ec6e45',
  '4f574a b06b33 a83622 b9bac2 e26a39',
  '465864 996439 c04924 b1bbc6 d87041',
  '475c68 9b937a b6794d a0baca d88762',
  '445c6a b2a68e f1eee5 b0c3d3 e59173',
  '455868 becbd1 fbfafa a6b7c7 d5835b',
  '425166 979385 ab393b b2b8c9 d1794b',
  '3e535e 92897f b93746 9eb3c7 dd8967',
  '384c60 a2b5bb e4bac8 91a6bc e88668'
].map((row) => row.split(' ').map((hex) => '#' + hex));

export function paint(canvas, state, { portrait = false, wash = true, clockSpace = false } = {}) {
  const { index: term, phase, night, sky: weather, daylight, dark } = state;
  const index = Math.floor(term / 6);
  const pen = canvas.getContext('2d'),
    small = portrait;
  const H = small ? 740 : 440,
    W = (canvas.width * H) / canvas.height;
  const zoom = canvas.height / H;
  pen.setTransform(zoom, 0, 0, zoom, 0, 0);
  pen.globalAlpha = 1;
  const [pine, foliage, accent, air, sun] = palette[term];
  const cloudy = ['rain', 'overcast', 'snow', 'fog'].includes(weather);
  const snow = weather === 'snow' || (!state.live && [19, 20, 23].includes(term));
  const base = night ? mix(pine, '#0e2134', 0.59) : pine,
    leaf = night ? mix(foliage, '#142c40', 0.42) : foliage;
  const twilight = !night && (daylight < 0.12 || daylight > 0.88);
  const sky = night ? mix(air, '#09142a', 0.83) : cloudy ? '#98acb4' : twilight ? '#f0b79c' : air;
  const paper = dark ? '#171d23' : '#f8f8f6',
    ink = night ? '#0c1d26' : '#1d3d40',
    mist = night ? '#61788c' : '#fcf8ec';
  let seed = 6245;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function mix(a, b, f) {
    let v = '';
    for (let k = 1; k <= 5; k += 2) {
      const c = parseInt(a.slice(k, k + 2), 16),
        d = parseInt(b.slice(k, k + 2), 16);
      v += Math.round(c * (1 - f) + d * f)
        .toString(16)
        .padStart(2, '0');
    }
    return '#' + v;
  }
  function gradient(x0, y0, x1, y1, colors) {
    const g = pen.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    return g;
  }
  function blot(x, y, w, h, color, alpha = 1, rot = 0) {
    pen.fillStyle = color;
    pen.globalAlpha = alpha;
    pen.beginPath();
    pen.ellipse(x, y, w, h, rot, 0, Math.PI * 2);
    pen.fill();
  }
  function path(pts, col, alpha = 1, stroke = 0) {
    pen.beginPath();
    for (const [x, y] of pts) pen.lineTo(x, y);
    pen.globalAlpha = alpha;
    if (stroke) {
      pen.strokeStyle = col;
      pen.lineWidth = stroke;
      pen.stroke();
    } else {
      pen.fillStyle = col;
      pen.fill();
    }
  }
  function ridge(points, scale) {
    const out = [points[0]];
    function seg(x, y, x2, y2, s) {
      if (x2 - x < 1.4) {
        out.push([x2, y2]);
        return;
      }
      const a = (x + x2) / 2,
        b = (y + y2) / 2 + (rand() - 0.5) * s;
      seg(x, y, a, b, s * 0.61);
      seg(a, b, x2, y2, s * 0.61);
    }
    for (let i = 1; i < points.length; i++) seg(...points[i - 1], ...points[i], scale);
    return out;
  }
  const h = small ? Math.min(H * (clockSpace ? 0.5 : 0.575), W * 0.97) : H,
    top = H - h,
    water = H - h * 0.21;
  const warm = night ? mix('#243246', air, 0.22) : mix(mist, sky, 0.08);
  pen.fillStyle = gradient(0, 0, 0, H, [sky, warm, warm, mix(warm, base, 0.37)]);
  pen.fillRect(0, 0, W, H);
  const sx = W * ((small ? 0.736 : 0.58) + (daylight - 0.5) * 0.16),
    sy = top + h * ((small ? 0.02 : 0.2) + 0.18 * Math.pow(2 * daylight - 1, 2)),
    r = h * 0.067;
  const shine = pen.createRadialGradient(sx, sy, r * 0.66, sx, sy, r * 4.4);
  shine.addColorStop(0, (night ? '#f4e2b4' : sun) + (cloudy ? '12' : '51'));
  shine.addColorStop(1, sun + '00');
  if (night && !cloudy) {
    for (let star = 0; star < 140; star++)
      blot(rand() * W, rand() * H * 0.49, 0.65, 0.65, '#f6f2d3', rand() * 0.64);
    if (phase > 0.03 && phase < 0.97) {
      blot(sx, sy, r * 4.4, r * 4.4, shine);
      pen.save();
      pen.translate(sx, sy);
      pen.scale(r / 16, r / 16);
      pen.fillStyle = '#ffedc0';
      pen.fill(new Path2D(moonPath(phase)));
      pen.restore();
    }
  } else if (!night) {
    blot(sx, sy, r * 4.4, r * 4.4, shine);
    blot(sx, sy, r, r, sun, cloudy ? 0.14 : 0.9);
  }
  seed = 6245;
  for (let i = 0; i < 180; i++) {
    blot(rand() * W, top + rand() * h * 0.54, rand() * W * 0.15, rand() * h * 0.013, mist, rand() * 0.11, -0.024);
  }
  const layer = (pts, fg, str, fuzz, trees) => {
    const pts2 = ridge(
        pts.map(([x, y]) => [W * x, top + y * h]),
        fuzz * h
      ),
      c = mix(warm, fg, str);
    const gy = Math.min(...pts2.map((p) => p[1]));
    path(
      pts2.concat([
        [W + 3, water + 1],
        [-3, water + 1]
      ]),
      gradient(0, gy, 0, water + 3, [c, mix(c, warm, 0.2), mix(c, warm, 0.86)])
    );
    for (const [x, y] of pts2) {
      const v = rand() * h * 0.055;
      for (let j = 0; j < 4; j++) {
        const k = rand() * v;
        blot(x - k * 0.5, y + k, rand() * 2 + 0.3, rand() * k + 0.5, rand() > 0.6 ? warm : c, rand() * 0.21, 0.38);
      }
      if (snow && !trees) blot(x, y + 1, 1.6, rand() * 4, mist, 0.43);
      if (trees && rand() < 0.53) {
        let t = ((1 + rand() ** 2 * 9) * h) / 400;
        path(
          [
            [x - t * 0.35, y + 2],
            [x, y - t],
            [x + t * 0.38, y + 2]
          ],
          mix(c, ink, 0.18),
          0.55
        );
      }
    }
  };
  layer(
    [
      [0, 0.42],
      [0.2, 0.48],
      [0.34, 0.33],
      [0.46, 0.48],
      [0.56, 0.39],
      [0.63, 0.46],
      [0.74, 0.27],
      [0.79, 0.33],
      [0.9, 0.15],
      [1, 0.35]
    ],
    night ? sky : '#647f86',
    0.28,
    0.069,
    false
  );
  layer(
    [
      [0, 0.42],
      [0.28, 0.67],
      [0.41, 0.51],
      [0.49, 0.57],
      [0.53, 0.53],
      [0.62, 0.59],
      [0.69, 0.45],
      [0.8, 0.54],
      [0.9, 0.36],
      [1, 0.24]
    ],
    night ? sky : '#44676d',
    0.42,
    0.076,
    false
  );
  layer(
    [
      [0, 0.39],
      [0.19, 0.46],
      [0.33, 0.59],
      [0.46, 0.55],
      [0.53, 0.67],
      [0.62, 0.71],
      [0.74, 0.57],
      [0.82, 0.61],
      [0.93, 0.49],
      [1, 0.39]
    ],
    night ? mix(sky, base, 0.45) : base,
    0.53,
    0.047,
    true
  );
  layer(
    [
      [0, 0.48],
      [0.23, 0.53],
      [0.37, 0.68],
      [0.49, 0.72],
      [0.58, 0.77],
      [0.71, 0.72],
      [0.76, 0.65],
      [0.86, 0.61],
      [1, 0.46]
    ],
    base,
    0.76,
    0.038,
    true
  );
  for (let i = 0; i < 780; i++) {
    const x = rand() * W,
      y = water + rand() * h * 0.21;
    blot(
      x,
      y,
      rand() * W * 0.036 + 0.4,
      rand() * 0.7 + 0.1,
      !night && Math.abs(x - sx) < rand() * r * 1.6 ? sun : rand() < 0.3 ? base : mist,
      rand() * 0.25
    );
  }
  const px = W * (small ? 0.682 : 0.794),
    py = top + h * 0.615,
    u = h / 440;
  const rock = ridge(
    [
      [W * 0.49, water + 3],
      [px - 72 * u, py + 23 * u],
      [px - 48 * u, py + 5 * u],
      [px + 19 * u, py + 4 * u],
      [px + 96 * u, water - 24 * u],
      [W * 1.1, water - 49 * u]
    ].sort((a, b) => a[0] - b[0]),
    10 * u
  );
  path(
    rock.concat([
      [W * 1.1, water + 5],
      [W * 0.49, water + 3]
    ]),
    gradient(0, py, 0, water, [mix(base, ink, 0.64), mix(base, ink, 0.2), mix(base, mist, 0.55)])
  );
  for (const [x, y] of rock) {
    for (let i = 0; i < 5; i++) {
      const v = rand() * (water - y);
      blot(x + v * 0.16, y + v, rand() * 2, rand() * 5, rand() > 0.55 ? ink : leaf, rand() * 0.33, -0.19);
    }
  }
  function tree(x, y, z, bloom = false) {
    pen.save();
    pen.translate(x, y);
    pen.scale(z, z);
    const trunk = mix(ink, '#563e2a', 0.27);
    path(
      [
        [-2, 2],
        [-1, -10],
        [-4, -19],
        [-1, -31],
        [1, -32],
        [-2, -19],
        [2, -10],
        [1, 2]
      ],
      trunk
    );
    for (let i = 0; i < 9; i++) {
      const a = (i % 2 ? 1 : -1) * (0.4 + rand() * 0.85) * (18 - i * 1.25),
        b = -14 - i * 2.7 - rand() * 6;
      path(
        [
          [-1, b + 10],
          [a * 0.33, b + 4],
          [a, b + 1]
        ],
        trunk,
        0.86,
        1.2
      );
      const color =
        snow && rand() > 0.4 ? '#e5ebf1' : bloom ? (rand() < 0.6 ? accent : leaf) : mix(ink, base, rand());
      for (let j = 0; j < (index === 3 && bloom ? 3 : 60); j++) {
        const l = rand() * 2 - 1,
          v = rand() * 5 - 2.5;
        blot(
          a + l * 8,
          b + v * (1 - l * l) + l * l * 1.9,
          0.7 + rand() * 2,
          rand() * 1.6 + 0.3,
          v < -0.7 ? mix(color, mist, 0.13) : color,
          0.6 + rand() * 0.4
        );
      }
    }
    pen.restore();
  }
  rock.forEach(([x, y]) => {
    if (rand() < 0.11 && Math.abs(x - px) > 26 * u) tree(x, y + 5 * u, (0.2 + rand() * 0.79) * u, rand() > 0.5);
  });
  tree(px + 50 * u, py + 15 * u, u * 1.55);
  tree(px - 49 * u, py + 15 * u, u * 0.9, index !== 3);
  pen.save();
  pen.translate(px, py);
  pen.scale(u, u);
  const post = mix(ink, '#7c4630', 0.67);
  function rect(x, y, w, h, c) {
    pen.fillStyle = c;
    pen.globalAlpha = 1;
    pen.fillRect(x, y, w, h);
  }
  rect(-25, -2, 50, 7, ink);
  rect(-29, 4, 58, 2, base);
  rect(-15, -22, 30, 19, night ? '#f3bd72' : '#e4bd81');
  for (const x of [-21, -15, -4, 4, 15, 21]) rect(x - 1, -25, 2.1, 26, post);
  rect(-24, -9, 48, 1, post);
  rect(-26, -24, 52, 4, post);
  for (let i = -24; i <= 24; i += 4) rect(i, -9, 1, 7, post);
  for (let j = 0; j < 2; j++) {
    const w = j ? 25 : 34,
      y = j ? -37 : -24;
    path(
      [
        [-w, y - 6],
        [-w * 0.75, y - 4],
        [-w * 0.46, y - 6],
        [-4, y - 14],
        [0, y - 19],
        [4, y - 14],
        [w * 0.46, y - 6],
        [w * 0.75, y - 4],
        [w, y - 6],
        [w * 0.87, y - 1],
        [w * 0.69, y + 1],
        [-w * 0.69, y + 1],
        [-w * 0.87, y - 1]
      ],
      ink
    );
    path(
      [
        [-w, y - 6],
        [-w * 0.7, y - 3],
        [-w * 0.46, y - 5],
        [0, y - 17],
        [w * 0.46, y - 5],
        [w * 0.7, y - 3],
        [w, y - 6]
      ],
      snow ? '#f5f2ee' : mix(ink, leaf, 0.61),
      1,
      1.6
    );
    if (!j) rect(-15, -38, 30, 6, post);
  }
  rect(-0.7, -61, 1.4, 9, ink);
  blot(0, -57, 1.9, 1.9, ink);
  pen.restore();
  if (cloudy || term === 4 || term === 14) {
    for (let i = 0; i < 240; i++)
      blot(
        rand() * W,
        top + h * (0.44 + rand() * 0.37),
        W * rand() * 0.17,
        rand() * 7,
        mist,
        weather === 'fog' ? 0.12 : 0.048,
        -0.04
      );
  }
  // Foreground, with a clear patch on which Xiaoman can stand.
  const bank = ridge(
    [
      [W * (small ? 0.32 : 0.52), H + 2],
      [W * 0.65, H - 9 * u],
      [W * 0.79, H - 25 * u],
      [W * 0.86, H - 34 * u],
      [W * 0.98, H - 34 * u],
      [W * 1.03, H - 45 * u]
    ],
    6 * u
  );
  path(
    bank.concat([
      [W * 1.04, H + 4],
      [0, H + 4]
    ]),
    snow ? mix(mist, leaf, 0.26) : mix(ink, base, 0.43)
  );
  bank.forEach(([x, y]) => {
    if (x < W * 0.81 || x > W * 0.97)
      for (let j = 0; j < 3; j++) {
        const z = (4 + rand() * 24) * u,
          a = rand() * 16 - 8;
        path(
          [
            [x - 1, y + 2],
            [x + a * 0.38, y - z * 0.7],
            [x + a, y - z],
            [x + a * 0.5, y - z * 0.56],
            [x + 1, y + 3]
          ],
          rand() > 0.3 ? base : leaf
        );
        if (rand() < 0.19 && index !== 3)
          blot(x + a, y - z, 1.6, 3.4, index === 0 ? accent : mix(leaf, accent, 0.5), 0.9, a * 0.08);
      }
  });
  if ([6, 9, 11].includes(term)) {
    // Lotus pads on the near water.
    for (let i = 0; i < 20; i++) {
      const x = W * (0.43 + rand() * 0.31),
        y = water + h * (0.07 + rand() * 0.11),
        size = (4 + rand() * 8) * u;
      blot(x, y, size, size * 0.3, mix(base, leaf, rand()), 0.92);
      if (i % 4 === 1)
        for (let j = -2; j <= 2; j++)
          blot(
            x - j * size * 0.21,
            y - size * 0.68,
            size * 0.22,
            size * 0.58,
            mix(accent, '#fff0d5', 0.22 * (j + 2)),
            0.93,
            j * 0.41
          );
    }
  }
  if ([7, 8, 13, 14, 15].includes(term)) {
    for (let i = 0; i < 53; i++) {
      const x = W * (0.46 + rand() * 0.34),
        y = H - (x / W - 0.46) * 58 * u,
        z = (26 + rand() * 55) * u;
      const a = (rand() - 0.68) * z * 0.56;
      path(
        [
          [x, H],
          [x + a * 0.29, y - z * 0.57],
          [x + a, y - z]
        ],
        leaf,
        0.88,
        1
      );
      for (let j = 0; j < 8; j++)
        blot(
          x + a * (1 - j * 0.048) + (j % 2 ? 1 : -1) * 1.6 * u,
          y - z + j * 2 * u,
          1.6 * u,
          3.2 * u,
          term >= 14 ? '#ede2c9' : accent,
          0.81,
          j % 2 ? 0.57 : -0.65
        );
    }
  }
  if (wash) {
    // Retain the sun and seasonal hues on dark paper without a band
    // of white glare next to the inscription.
    if (dark && !night) {
      pen.globalAlpha = 1;
      pen.fillStyle = gradient(0, 0, W, H, ['#112033aa', '#1c30485e', '#33425935']);
      pen.fillRect(0, 0, W, H);
    }
    const fade = small
      ? gradient(0, 0, 0, H, [paper + 'f9', paper + 'e2', paper + '00', paper + '00'])
      : gradient(0, 0, W, 0, [paper, paper + 'f0', paper + '17', paper + '00', paper + '00']);
    pen.fillStyle = fade;
    pen.globalAlpha = 1;
    pen.fillRect(0, 0, W, H);
    if (!small) {
      pen.fillStyle = gradient(0, 0, W * 0.55, 0, [paper, paper + 'bf', paper + '00']);
      pen.fillRect(0, 0, W, H);
    } else if (!clockSpace) {
      // Leave a patch of paper under the verse even when a dark theme
      // frames a bright daytime scene (and vice versa).
      pen.save();
      pen.scale(W, H);
      const paperEdge = pen.createRadialGradient(0.19, 0.38, 0.16, 0.19, 0.38, 0.51);
      paperEdge.addColorStop(0, paper + 'ff');
      paperEdge.addColorStop(0.54, paper + 'd8');
      paperEdge.addColorStop(1, paper + '00');
      pen.fillStyle = paperEdge;
      pen.fillRect(0, 0, 1, 1);
      pen.restore();
    }
  }
  // A small repeating paper grain avoids reading back a full 4K canvas.
  const tile = document.createElement('canvas');
  tile.width = tile.height = 160;
  const grain = tile.getContext('2d'),
    pixels = grain.createImageData(160, 160);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = rand() > 0.5 ? 255 : 0;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = v;
    pixels.data[i + 3] = rand() * 8;
  }
  grain.putImageData(pixels, 0, 0);
  pen.resetTransform();
  pen.globalAlpha = 1;
  pen.fillStyle = pen.createPattern(tile, 'repeat');
  pen.fillRect(0, 0, canvas.width, canvas.height);
}
