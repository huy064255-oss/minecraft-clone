import * as THREE from 'three';
import { TILE } from './blocks.js';

export const ATLAS_GRID = 4; // 4x4 grid of 16x16 tiles = 64x64 px (supports up to 16 tiles)
export const TILE_SIZE = 16;
export const ATLAS_SIZE = ATLAS_GRID * TILE_SIZE;

function pixelRand(x, y, seed) {
  let h = Math.imul(x + 17, 374761393) + Math.imul(y + 31, 668265263) + Math.imul(seed, 1274126177);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function shadeRGB(r, g, b, delta) {
  return `rgb(${clampByte(r + delta)},${clampByte(g + delta)},${clampByte(b + delta)})`;
}

function drawTilePixels(ctx, ox, oy, painter) {
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const color = painter(x, y);
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

export function createTextureAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const paintTile = (tileIndex, painter) => {
    const col = tileIndex % ATLAS_GRID;
    const row = Math.floor(tileIndex / ATLAS_GRID);
    drawTilePixels(ctx, col * TILE_SIZE, row * TILE_SIZE, painter);
  };

  // Grass Top
  paintTile(TILE.GRASS_TOP, (x, y) => {
    const n = (pixelRand(x, y, 1) - 0.5) * 32;
    return shadeRGB(92, 168, 56, n);
  });

  // Grass Side
  paintTile(TILE.GRASS_SIDE, (x, y) => {
    const grassDepth = 3 + Math.floor(pixelRand(x, 0, 2) * 3);
    const n = (pixelRand(x, y, 3) - 0.5) * 26;
    if (y < grassDepth) {
      return shadeRGB(92, 168, 56, n);
    }
    return shadeRGB(134, 96, 67, n);
  });

  // Dirt
  paintTile(TILE.DIRT, (x, y) => {
    const n = (pixelRand(x, y, 4) - 0.5) * 28;
    const pebble = pixelRand(x, y, 5) > 0.9 ? -22 : 0;
    return shadeRGB(134, 96, 67, n + pebble);
  });

  // Stone
  paintTile(TILE.STONE, (x, y) => {
    const n = (pixelRand(x, y, 6) - 0.5) * 26;
    const streak = pixelRand(Math.floor(x / 2), y, 7) > 0.78 ? -16 : 0;
    return shadeRGB(128, 128, 128, n + streak);
  });

  // Cobblestone
  paintTile(TILE.COBBLESTONE, (x, y) => {
    const isMortar =
      y % 5 === 0 ||
      (x + (Math.floor(y / 5) % 2) * 3) % 6 === 0;
    const n = (pixelRand(x, y, 8) - 0.5) * 24;
    if (isMortar) return shadeRGB(84, 84, 84, n * 0.5);
    return shadeRGB(124, 124, 124, n);
  });

  // Wood Plank
  paintTile(TILE.WOOD_PLANK, (x, y) => {
    const seam = y % 4 === 0 || (x === 0 && Math.floor(y / 4) % 2 === 0) || (x === 8 && Math.floor(y / 4) % 2 === 1);
    const n = (pixelRand(x, y, 9) - 0.5) * 18;
    if (seam) return shadeRGB(115, 82, 46, n * 0.4);
    return shadeRGB(168, 126, 76, n);
  });

  // Oak Log Side
  paintTile(TILE.OAK_LOG_SIDE, (x, y) => {
    const bark = ((x % 3 === 0 ? -12 : 6) + (pixelRand(x, Math.floor(y / 2), 10) - 0.5) * 22);
    return shadeRGB(102, 76, 48, bark);
  });

  // Oak Log Top
  paintTile(TILE.OAK_LOG_TOP, (x, y) => {
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const dist = Math.max(dx, dy);
    if (dist > 6.2) return shadeRGB(92, 68, 42, 0);
    const ring = Math.floor(dist) % 2 === 0 ? 12 : -10;
    return shadeRGB(168, 134, 86, ring + (pixelRand(x, y, 11) - 0.5) * 10);
  });

  // Oak Leaves (semi-transparent gaps)
  paintTile(TILE.OAK_LEAVES, (x, y) => {
    if (pixelRand(x, y, 12) < 0.22) return null; // transparent hole
    const n = (pixelRand(x, y, 13) - 0.5) * 34;
    return shadeRGB(58, 132, 42, n);
  });

  // Sand
  paintTile(TILE.SAND, (x, y) => {
    const n = (pixelRand(x, y, 14) - 0.5) * 22;
    return shadeRGB(219, 206, 152, n);
  });

  // Water
  paintTile(TILE.WATER, (x, y) => {
    const wave = Math.sin((x + y) * 0.6) * 10;
    return `rgba(${clampByte(48 + wave)}, ${clampByte(122 + wave)}, 218, 0.72)`;
  });

  // Glass
  paintTile(TILE.GLASS, (x, y) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    if (border) return 'rgba(205, 236, 248, 0.9)';
    if ((x === 3 && y === 3) || (x === 4 && y === 2) || (x === 11 && y === 12)) {
      return 'rgba(255, 255, 255, 0.85)';
    }
    return 'rgba(180, 230, 250, 0.16)';
  });

  // Brick
  paintTile(TILE.BRICK, (x, y) => {
    const mortar = y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0;
    const n = (pixelRand(x, y, 15) - 0.5) * 18;
    if (mortar) return shadeRGB(190, 186, 178, n * 0.4);
    return shadeRGB(154, 72, 56, n);
  });

  // Bedrock
  paintTile(TILE.BEDROCK, (x, y) => {
    const n = (pixelRand(x, y, 16) - 0.5) * 56;
    return shadeRGB(58, 58, 58, n);
  });

  // Coal Ore
  paintTile(TILE.COAL_ORE, (x, y) => {
    const isCoal =
      ((x >= 3 && x <= 5 && y >= 3 && y <= 5) ||
        (x >= 9 && x <= 12 && y >= 6 && y <= 8) ||
        (x >= 5 && x <= 7 && y >= 10 && y <= 13)) &&
      pixelRand(x, y, 17) > 0.25;
    if (isCoal) return shadeRGB(36, 36, 40, (pixelRand(x, y, 18) - 0.5) * 14);
    const n = (pixelRand(x, y, 6) - 0.5) * 26;
    return shadeRGB(128, 128, 128, n);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return { texture, canvas };
}

export function getTileUVs(tileIndex) {
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  const step = 1 / ATLAS_GRID;
  // Flip V for canvas-to-WebGL UV orientation
  const u0 = col * step;
  const u1 = u0 + step;
  const v1 = 1 - row * step;
  const v0 = v1 - step;
  // Small inset to avoid texture bleeding on tile edges
  const eps = 0.001;
  return {
    u0: u0 + eps,
    u1: u1 - eps,
    v0: v0 + eps,
    v1: v1 - eps,
  };
}

export function drawTileIcon(atlasCanvas, targetCanvas, tileIndex) {
  const ctx = targetCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  ctx.drawImage(
    atlasCanvas,
    col * TILE_SIZE,
    row * TILE_SIZE,
    TILE_SIZE,
    TILE_SIZE,
    0,
    0,
    targetCanvas.width,
    targetCanvas.height
  );
}
