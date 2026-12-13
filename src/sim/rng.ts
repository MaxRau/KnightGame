/**
 * Seedable PRNG (sfc32) whose state lives in GameState, so every random outcome is
 * reproducible from the seed and the sequence of commands/advances.
 */
export type RngState = [number, number, number, number];

/** Derive an initial RNG state from a 32-bit seed (splitmix32). */
export function seedRng(seed: number): RngState {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
  const state: RngState = [next(), next(), next(), next()];
  // Warm up to decorrelate nearby seeds.
  for (let i = 0; i < 12; i++) nextFloat(state);
  return state;
}

/** Returns a float in [0, 1) and advances the given RNG state in place. */
export function nextFloat(st: RngState): number {
  let [a, b, c, d] = st;
  const t = (((a + b) >>> 0) + d) >>> 0;
  d = (d + 1) >>> 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) >>> 0;
  c = (c << 21) | (c >>> 11);
  c = (c + t) >>> 0;
  st[0] = a >>> 0;
  st[1] = b >>> 0;
  st[2] = c >>> 0;
  st[3] = d;
  return t / 4294967296;
}

/** Uniform integer in [min, max] inclusive. */
export function nextInt(st: RngState, min: number, max: number): number {
  return min + Math.floor(nextFloat(st) * (max - min + 1));
}
