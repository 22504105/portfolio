/**
 * Renders the app icon set from the approved design 33-app-icon (variant A: a cream four-point
 * concave star on Rosewood Deep). The star is the design's own SVG path
 * (M50 8 C50 34 34 50 8 50 …), flattened and filled with 4×4 supersampling for smooth edges.
 *
 *   node scripts/build-icons.mjs
 *
 * Writes into assets/images: icon.png (1024, full bleed), android-icon-foreground.png (adaptive
 * foreground, star inside the 66 % safe circle), android-icon-background.png (solid),
 * android-icon-monochrome.png (Material You themed icon), favicon.png (48).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { PNG } from 'pngjs';

const ROSEWOOD_DEEP = [0x9a, 0x55, 0x60];
const CREAM = [0xff, 0xf7, 0xe6];
const WHITE = [0xff, 0xff, 0xff];
const OUT = join(import.meta.dirname, '..', 'assets', 'images');

/** The design path in a 100×100 box: four cubic curves from tip to tip. */
const SEGMENTS = [
  [
    [50, 8],
    [50, 34],
    [34, 50],
    [8, 50],
  ],
  [
    [8, 50],
    [34, 50],
    [50, 66],
    [50, 92],
  ],
  [
    [50, 92],
    [50, 66],
    [66, 50],
    [92, 50],
  ],
  [
    [92, 50],
    [66, 50],
    [50, 34],
    [50, 8],
  ],
];

function cubic([p0, p1, p2, p3], t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ];
}

/** Star outline as a polygon in the 100×100 box. */
const POLY = SEGMENTS.flatMap((seg) => Array.from({ length: 200 }, (_, i) => cubic(seg, i / 200)));

/** Sorted x crossings of the outline with the horizontal line y (even-odd fill between pairs). */
function crossings(y) {
  const xs = [];
  for (let i = 0, j = POLY.length - 1; i < POLY.length; j = i++) {
    const [xi, yi] = POLY[i];
    const [xj, yj] = POLY[j];
    if (yi > y !== yj > y) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
  }
  return xs.sort((a, b) => a - b);
}

function insideRow(xs, x) {
  let hit = false;
  for (const c of xs) {
    if (c > x) break;
    hit = !hit;
  }
  return hit;
}

/**
 * @param size   output size in px
 * @param bg     background rgb, or null for transparent
 * @param fg     star rgb
 * @param scale  width of the 100-unit star box as a share of the canvas
 */
function render(name, size, bg, fg, scale) {
  const png = new PNG({ width: size, height: size });
  const box = size * scale;
  const off = (size - box) / 2;
  const S = 4;
  for (let py = 0; py < size; py++) {
    const rows = Array.from({ length: S }, (_, sy) =>
      crossings(((py + (sy + 0.5) / S - off) / box) * 100),
    );
    for (let px = 0; px < size; px++) {
      let cover = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = ((px + (sx + 0.5) / S - off) / box) * 100;
          if (insideRow(rows[sy], x)) cover++;
        }
      }
      const a = cover / (S * S);
      const i = (py * size + px) * 4;
      if (bg) {
        for (let c = 0; c < 3; c++) png.data[i + c] = Math.round(bg[c] * (1 - a) + fg[c] * a);
        png.data[i + 3] = 255;
      } else {
        for (let c = 0; c < 3; c++) png.data[i + c] = fg[c];
        png.data[i + 3] = Math.round(a * 255);
      }
    }
  }
  writeFileSync(join(OUT, name), PNG.sync.write(png));
  console.log('wrote', name);
}

// Legacy / store icon: full bleed (launchers and iOS apply their own mask), star as in the design.
render('icon.png', 1024, ROSEWOOD_DEEP, CREAM, 0.62);
// Adaptive icon (108 dp canvas, 72 dp safe circle): tips stay well inside the 66 % circle.
render('android-icon-foreground.png', 1024, null, CREAM, 0.6);
render('android-icon-background.png', 1024, ROSEWOOD_DEEP, ROSEWOOD_DEEP, 0.6);
render('android-icon-monochrome.png', 1024, null, WHITE, 0.6);
render('favicon.png', 48, ROSEWOOD_DEEP, CREAM, 0.62);
