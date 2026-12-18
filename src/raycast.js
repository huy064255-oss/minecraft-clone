import { BLOCK, isFluid } from './blocks.js';

// Amanatides & Woo 3D DDA voxel traversal
export function raycastVoxel(world, origin, dir, maxDist = 6) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);

  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;

  const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;

  let tMaxX =
    dir.x !== 0
      ? ((dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX)
      : Infinity;
  let tMaxY =
    dir.y !== 0
      ? ((dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY)
      : Infinity;
  let tMaxZ =
    dir.z !== 0
      ? ((dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ)
      : Infinity;

  let normal = [0, 0, 0];
  let dist = 0;

  while (dist <= maxDist) {
    const blockId = world.getBlock(x, y, z);
    if (blockId !== BLOCK.AIR && !isFluid(blockId)) {
      return { x, y, z, normal, blockId, distance: dist };
    }

    if (tMaxX < tMaxY) {
      if (tMaxX < tMaxZ) {
        x += stepX;
        dist = tMaxX;
        tMaxX += tDeltaX;
        normal = [-stepX, 0, 0];
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        normal = [0, 0, -stepZ];
      }
    } else {
      if (tMaxY < tMaxZ) {
        y += stepY;
        dist = tMaxY;
        tMaxY += tDeltaY;
        normal = [0, -stepY, 0];
      } else {
        z += stepZ;
        dist = tMaxZ;
        tMaxZ += tDeltaZ;
        normal = [0, 0, -stepZ];
      }
    }
  }

  return null;
}
