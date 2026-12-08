// Face-on sticker orders in the drawing. The cube-shaped puzzles start white
// up and green front, while the Pyraminx starts green front and yellow down.
export const cubeColors = { U: 'white', L: 'orange', F: 'green', R: 'red', B: 'blue', D: 'yellow' };
export const pyraminxColors = { L: 'red', F: 'green', R: 'blue', D: 'yellow' };
export const ftoColors = {
  U: 'white',
  F: 'green',
  BR: 'gray',
  BL: 'orange',
  D: 'yellow',
  B: 'blue',
  R: 'red',
  L: 'purple',
};
export const colorCodes = { w: 'white', y: 'yellow', r: 'red', o: 'orange', b: 'blue', g: 'green' };

export const sideEventPositions = [
  {
    event: '222',
    name: '2×2',
    setup: 'R',
    colors: cubeColors,
    faces: { U: 'wgwg', L: 'oooo', F: 'gygy', R: 'rrrr', B: 'wbwb', D: 'ybyb' },
  },
  {
    event: 'pyram',
    name: 'Pyraminx',
    setup: "U r'",
    colors: pyraminxColors,
    faces: { L: 'rrgggrrgr', F: 'bbbbggggb', R: 'rrrbbrbby', D: 'yyyygyyyy' },
  },
  {
    event: 'skewb',
    name: 'Skewb',
    setup: 'R',
    colors: cubeColors,
    faces: { U: 'wgwww', L: 'oowoo', F: 'gggog', R: 'ryyyy', B: 'rbrrr', D: 'ybbbb' },
  },
];
