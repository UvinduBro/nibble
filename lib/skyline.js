// Colombo's skyline as shapes on a 420 × 280 board (ground at y = 252), drawn left to right roughly
// as seen from Beira Lake: Lotus Tower, the World Trade Center twins, Bank of Ceylon, Altair (one
// straight tower, one leaning into it), Cinnamon Life, ITC Ratnadipa and One Galle Face, with lower
// blocks in between. components/landing/MakersSkyline.js fills these with dots.
export const SKY_W = 420, SKY_H = 280, GROUND = 252;

const rect = (x, top, w) => [[x, GROUND], [x, top], [x + w, top], [x + w, GROUND]];
// a shape from a list of points along its outline
export const BUILDINGS = [
  // low blocks first (behind)
  { name: '', poly: rect(8, 214, 30) }, { name: '', poly: rect(96, 200, 26) }, { name: '', poly: rect(176, 206, 16) },
  { name: '', poly: rect(250, 196, 14) }, { name: '', poly: rect(330, 210, 18) }, { name: '', poly: rect(390, 200, 26) },
  { name: '', poly: rect(40, 226, 22) }, { name: '', poly: rect(150, 222, 22) },
  // World Trade Center: two identical slabs
  { name: 'World Trade Center', poly: rect(124, 92, 17) }, { name: 'World Trade Center', poly: rect(145, 92, 17) },
  // Bank of Ceylon: round tower with a stepped crown
  { name: 'Bank of Ceylon', poly: [[168, GROUND], [168, 132], [171, 126], [175, 121], [181, 121], [185, 126], [188, 132], [188, GROUND]] },
  // Altair: the straight tower and the one leaning against it
  { name: 'Altair', poly: rect(198, 78, 15) },
  { name: 'Altair', poly: [[214, GROUND], [229, GROUND], [222, 86], [213, 86]] },
  // Cinnamon Life: the tallest block, a little waist and a cut top
  { name: 'Cinnamon Life', poly: [[236, GROUND], [236, 120], [239, 96], [237, 68], [244, 58], [260, 58], [262, 68], [260, 96], [263, 120], [263, GROUND]] },
  // ITC Ratnadipa: two towers with curved crowns
  { name: 'ITC Ratnadipa', poly: [[270, GROUND], [270, 102], [274, 94], [280, 91], [286, 94], [288, 100], [288, GROUND]] },
  { name: 'ITC Ratnadipa', poly: [[292, GROUND], [292, 116], [296, 109], [302, 107], [307, 110], [309, 116], [309, GROUND]] },
  // One Galle Face: a tall slab with a sloped roof
  { name: 'One Galle Face', poly: [[318, GROUND], [318, 98], [338, 84], [338, GROUND]] },
  { name: '', poly: rect(342, 150, 20) }, { name: '', poly: rect(364, 170, 22) },
];

// Lotus Tower: a slim shaft, the lotus bud near the top and a spire. Built from a few shapes so the
// bud can glow on its own.
export const LOTUS_X = 62;
export const LOTUS = {
  name: 'Lotus Tower',
  shaft: [[LOTUS_X - 9, GROUND], [LOTUS_X - 4, 100], [LOTUS_X + 4, 100], [LOTUS_X + 9, GROUND]],
  base: [[LOTUS_X - 16, GROUND], [LOTUS_X - 12, 230], [LOTUS_X + 12, 230], [LOTUS_X + 16, GROUND]],
  // the bud: wide in the middle, closed at the bottom, petals at the top
  bud: [[LOTUS_X - 3, 104], [LOTUS_X - 12, 96], [LOTUS_X - 19, 84], [LOTUS_X - 21, 70], [LOTUS_X - 20, 58], [LOTUS_X - 16, 44], [LOTUS_X - 11, 54], [LOTUS_X - 7, 40], [LOTUS_X - 3, 50], [LOTUS_X, 36], [LOTUS_X + 3, 50], [LOTUS_X + 7, 40], [LOTUS_X + 11, 54], [LOTUS_X + 16, 44], [LOTUS_X + 20, 58], [LOTUS_X + 21, 70], [LOTUS_X + 19, 84], [LOTUS_X + 12, 96], [LOTUS_X + 3, 104]],
  spire: [[LOTUS_X - 2, 40], [LOTUS_X - 1, 6], [LOTUS_X + 1, 6], [LOTUS_X + 2, 40]],
};

export function inside([x, y], poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
