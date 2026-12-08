import { solveFtoFacelets } from '../shared/vendor/fto-solver.js';

self.onmessage = ({ data }: MessageEvent<number[]>) => {
  self.postMessage(solveFtoFacelets(data));
};
