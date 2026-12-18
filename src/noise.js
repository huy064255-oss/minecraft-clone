// Deterministic seeded 2D/3D gradient/value noise with fBm

export class SeededNoise {
  constructor(seed = 1337) {
    this.seed = seed >>> 0;
  }

  hash2(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(this.seed, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  hash3(x, y, z) {
    let h =
      Math.imul(x, 374761393) +
      Math.imul(y, 668265263) +
      Math.imul(z, 2147483647) +
      Math.imul(this.seed, 1442695041);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  static fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  static lerp(a, b, t) {
    return a + (b - a) * t;
  }

  noise2D(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;

    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(yf);

    const n00 = this.hash2(xi, yi);
    const n10 = this.hash2(xi + 1, yi);
    const n01 = this.hash2(xi, yi + 1);
    const n11 = this.hash2(xi + 1, yi + 1);

    const nx0 = SeededNoise.lerp(n00, n10, u);
    const nx1 = SeededNoise.lerp(n01, n11, u);
    return SeededNoise.lerp(nx0, nx1, v) * 2 - 1;
  }

  noise3D(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const xf = x - xi;
    const yf = y - yi;
    const zf = z - zi;

    const u = SeededNoise.fade(xf);
    const v = SeededNoise.fade(yf);
    const w = SeededNoise.fade(zf);

    const c000 = this.hash3(xi, yi, zi);
    const c100 = this.hash3(xi + 1, yi, zi);
    const c010 = this.hash3(xi, yi + 1, zi);
    const c110 = this.hash3(xi + 1, yi + 1, zi);
    const c001 = this.hash3(xi, yi, zi + 1);
    const c101 = this.hash3(xi + 1, yi, zi + 1);
    const c011 = this.hash3(xi, yi + 1, zi + 1);
    const c111 = this.hash3(xi + 1, yi + 1, zi + 1);

    const x00 = SeededNoise.lerp(c000, c100, u);
    const x10 = SeededNoise.lerp(c010, c110, u);
    const x01 = SeededNoise.lerp(c001, c101, u);
    const x11 = SeededNoise.lerp(c011, c111, u);

    const y0 = SeededNoise.lerp(x00, x10, v);
    const y1 = SeededNoise.lerp(x01, x11, v);

    return SeededNoise.lerp(y0, y1, w) * 2 - 1;
  }

  fbm2D(x, y, octaves = 4, lacunarity = 2.0, gain = 0.5) {
    let sum = 0;
    let amp = 1;
    let freq = 1;
    let maxAmp = 0;

    for (let i = 0; i < octaves; i++) {
      sum += this.noise2D(x * freq, y * freq) * amp;
      maxAmp += amp;
      amp *= gain;
      freq *= lacunarity;
    }

    return sum / maxAmp;
  }
}
