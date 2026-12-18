import * as THREE from 'three';
import { BLOCK, getBlockTile, isTransparent } from './blocks.js';
import { SeededNoise } from './noise.js';
import { getTileUVs } from './textures.js';

export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 64;
export const SEA_LEVEL = 22;
export const RENDER_DISTANCE = 4;

const FACES = [
  {
    dir: 'top',
    normal: [0, 1, 0],
    shade: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    dir: 'bottom',
    normal: [0, -1, 0],
    shade: 0.58,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    dir: 'side',
    normal: [1, 0, 0],
    shade: 0.8,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    dir: 'side',
    normal: [-1, 0, 0],
    shade: 0.8,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  {
    dir: 'side',
    normal: [0, 0, 1],
    shade: 0.88,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    dir: 'side',
    normal: [0, 0, -1],
    shade: 0.88,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

export class World {
  constructor(scene, atlasTexture, seed = 42197) {
    this.scene = scene;
    this.seed = seed;
    this.noise = new SeededNoise(seed);
    this.chunks = new Map();
    this.edits = new Map(); // "x,y,z" -> blockId
    this.dirtyChunks = new Set();
    this.waterQueue = new Set();
    this.waterLevels = new Map(); // "x,y,z" -> spread distance (0 = source, max 6)
    this.waterTickTimer = 0;

    this.opaqueMaterial = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      alphaTest: 0.5,
    });

    this.waterMaterial = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.glassMaterial = new THREE.MeshLambertMaterial({
      map: atlasTexture,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  static chunkKey(cx, cz) {
    return `${cx},${cz}`;
  }

  static worldToChunk(v) {
    return Math.floor(v / CHUNK_SIZE);
  }

  static localCoord(v) {
    return ((v % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
  }

  getSurfaceHeight(wx, wz) {
    const continent = this.noise.fbm2D(wx * 0.008, wz * 0.008, 3, 2.0, 0.5);
    const hills = this.noise.fbm2D(wx * 0.025 + 100, wz * 0.025 + 100, 4, 2.1, 0.5);
    const height = 24 + continent * 10 + hills * 11;
    return Math.max(4, Math.min(CHUNK_HEIGHT - 12, Math.floor(height)));
  }

  hasTreeAt(wx, wz) {
    const surface = this.getSurfaceHeight(wx, wz);
    if (surface <= SEA_LEVEL + 1) return false;
    // Grid-jittered deterministic tree placement so trees don't clump
    const h = this.noise.hash2(wx, wz);
    if (h < 0.986) return false;
    // Ensure no neighbor within 1 block also has a higher hash
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        if (dx === 0 && dz === 0) continue;
        if (this.noise.hash2(wx + dx, wz + dz) > h) {
          return false;
        }
      }
    }
    return true;
  }

  generateChunk(cx, cz) {
    const key = World.chunkKey(cx, cz);
    if (this.chunks.has(key)) return this.chunks.get(key);

    const blocks = new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const index = (lx, y, lz) => (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        const surface = this.getSurfaceHeight(wx, wz);
        const isBeach = surface <= SEA_LEVEL + 1;

        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let block = BLOCK.AIR;

          if (y === 0) {
            block = BLOCK.BEDROCK;
          } else if (y <= surface) {
            // Simple 3D cave carving
            const cave =
              y > 2 && y < surface - 2
                ? this.noise.noise3D(wx * 0.06, y * 0.08, wz * 0.06)
                : 0;
            if (cave > 0.45) {
              block = BLOCK.AIR;
            } else if (y === surface) {
              block = isBeach ? BLOCK.SAND : BLOCK.GRASS;
            } else if (y >= surface - 3) {
              block = isBeach ? BLOCK.SAND : BLOCK.DIRT;
            } else {
              const ore = this.noise.noise3D(wx * 0.14 + 50, y * 0.14, wz * 0.14 + 50);
              block = ore > 0.42 ? BLOCK.COAL_ORE : BLOCK.STONE;
            }
          } else if (y <= SEA_LEVEL) {
            block = BLOCK.WATER;
          }

          blocks[index(lx, y, lz)] = block;
        }
      }
    }

    // Place trees (checking +/-2 blocks around chunk so canopies cross borders cleanly)
    for (let tx = baseX - 2; tx < baseX + CHUNK_SIZE + 2; tx++) {
      for (let tz = baseZ - 2; tz < baseZ + CHUNK_SIZE + 2; tz++) {
        if (!this.hasTreeAt(tx, tz)) continue;

        const groundY = this.getSurfaceHeight(tx, tz);
        const trunkHeight = 4 + Math.floor(this.noise.hash2(tx + 7, tz + 13) * 2);
        const topY = groundY + trunkHeight;

        // Leaves canopy
        for (let dy = -1; dy <= 2; dy++) {
          const radius = dy === 2 ? 1 : 2;
          for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
              if (dy === 2 && Math.abs(dx) === 1 && Math.abs(dz) === 1) continue;
              if (dy <= 0 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;

              const wx = tx + dx;
              const wz = tz + dz;
              const wy = topY + dy;
              if (
                wx >= baseX &&
                wx < baseX + CHUNK_SIZE &&
                wz >= baseZ &&
                wz < baseZ + CHUNK_SIZE &&
                wy > 0 &&
                wy < CHUNK_HEIGHT
              ) {
                const lx = wx - baseX;
                const lz = wz - baseZ;
                if (blocks[index(lx, wy, lz)] === BLOCK.AIR) {
                  blocks[index(lx, wy, lz)] = BLOCK.OAK_LEAVES;
                }
              }
            }
          }
        }

        // Trunk
        if (tx >= baseX && tx < baseX + CHUNK_SIZE && tz >= baseZ && tz < baseZ + CHUNK_SIZE) {
          const lx = tx - baseX;
          const lz = tz - baseZ;
          for (let y = groundY + 1; y <= topY; y++) {
            if (y < CHUNK_HEIGHT) {
              blocks[index(lx, y, lz)] = BLOCK.OAK_LOG;
            }
          }
        }
      }
    }

    // Apply saved edits inside this chunk
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = baseX + lx;
        const wz = baseZ + lz;
        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          const editKey = `${wx},${y},${wz}`;
          if (this.edits.has(editKey)) {
            blocks[index(lx, y, lz)] = this.edits.get(editKey);
          }
        }
      }
    }

    const chunk = {
      cx,
      cz,
      blocks,
      opaqueMesh: null,
      waterMesh: null,
      glassMesh: null,
    };
    this.chunks.set(key, chunk);
    return chunk;
  }

  getBlock(wx, wy, wz) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return BLOCK.AIR;
    const cx = World.worldToChunk(wx);
    const cz = World.worldToChunk(wz);
    const chunk = this.chunks.get(World.chunkKey(cx, cz));
    if (!chunk) return BLOCK.AIR;
    const lx = World.localCoord(wx);
    const lz = World.localCoord(wz);
    return chunk.blocks[(wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
  }

  setBlock(wx, wy, wz, blockId, { triggerWater = true } = {}) {
    if (wy < 0 || wy >= CHUNK_HEIGHT) return false;
    const cx = World.worldToChunk(wx);
    const cz = World.worldToChunk(wz);
    const chunk = this.chunks.get(World.chunkKey(cx, cz));
    if (!chunk) return false;

    const lx = World.localCoord(wx);
    const lz = World.localCoord(wz);
    chunk.blocks[(wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] = blockId;
    this.edits.set(`${wx},${wy},${wz}`, blockId);

    this.dirtyChunks.add(World.chunkKey(cx, cz));
    if (lx === 0) this.dirtyChunks.add(World.chunkKey(cx - 1, cz));
    if (lx === CHUNK_SIZE - 1) this.dirtyChunks.add(World.chunkKey(cx + 1, cz));
    if (lz === 0) this.dirtyChunks.add(World.chunkKey(cx, cz - 1));
    if (lz === CHUNK_SIZE - 1) this.dirtyChunks.add(World.chunkKey(cx, cz + 1));

    if (triggerWater) {
      if (blockId === BLOCK.WATER) {
        const key = `${wx},${wy},${wz}`;
        if (!this.waterLevels.has(key)) this.waterLevels.set(key, 0);
        this.waterQueue.add(key);
      } else {
        this.waterLevels.delete(`${wx},${wy},${wz}`);
        this.enqueueWaterAround(wx, wy, wz);
      }
    }
    return true;
  }

  enqueueWaterAround(wx, wy, wz) {
    const dirs = [
      [0, 1, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    for (const [dx, dy, dz] of dirs) {
      const nx = wx + dx;
      const ny = wy + dy;
      const nz = wz + dz;
      if (this.getBlock(nx, ny, nz) === BLOCK.WATER) {
        this.waterQueue.add(`${nx},${ny},${nz}`);
      }
    }
  }

  updateWater(dt, onFlowBlock = null) {
    if (this.waterQueue.size === 0) return false;
    this.waterTickTimer += dt;
    if (this.waterTickTimer < 0.22) return false;
    this.waterTickTimer = 0;

    const batch = [];
    for (const key of this.waterQueue) {
      batch.push(key);
      this.waterQueue.delete(key);
      if (batch.length >= 64) break;
    }

    let changed = false;
    const horiz = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    for (const key of batch) {
      const [x, y, z] = key.split(',').map(Number);
      if (this.getBlock(x, y, z) !== BLOCK.WATER) continue;

      const level = this.waterLevels.get(key) ?? 0;

      // 1. Flow straight down if air below
      if (y > 1 && this.getBlock(x, y - 1, z) === BLOCK.AIR) {
        const downKey = `${x},${y - 1},${z}`;
        this.waterLevels.set(downKey, 0);
        if (this.setBlock(x, y - 1, z, BLOCK.WATER, { triggerWater: false })) {
          this.waterQueue.add(downKey);
          onFlowBlock?.(x, y - 1, z, BLOCK.WATER);
          changed = true;
        }
        continue;
      }

      // 2. Flow horizontally if supported below and within spread range
      if (level >= 6) continue;
      const below = this.getBlock(x, y - 1, z);
      if (below === BLOCK.AIR) continue;

      for (const [dx, dz] of horiz) {
        const nx = x + dx;
        const nz = z + dz;
        if (this.getBlock(nx, y, nz) === BLOCK.AIR) {
          const nextKey = `${nx},${y},${nz}`;
          this.waterLevels.set(nextKey, level + 1);
          if (this.setBlock(nx, y, nz, BLOCK.WATER, { triggerWater: false })) {
            this.waterQueue.add(nextKey);
            onFlowBlock?.(nx, y, nz, BLOCK.WATER);
            changed = true;
          }
        }
      }
    }

    return changed;
  }

  buildChunkMesh(chunk) {
    const { cx, cz, blocks } = chunk;
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;

    const opaque = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
    const water = { positions: [], normals: [], uvs: [], colors: [], indices: [] };
    const glass = { positions: [], normals: [], uvs: [], colors: [], indices: [] };

    for (let y = 0; y < CHUNK_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const blockId = blocks[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx];
          if (blockId === BLOCK.AIR) continue;

          const wx = baseX + lx;
          const wz = baseZ + lz;
          const blockTransp = isTransparent(blockId);
          const target =
            blockId === BLOCK.WATER
              ? water
              : blockId === BLOCK.GLASS
              ? glass
              : opaque;

          for (const face of FACES) {
            const [nx, ny, nz] = face.normal;
            const neighbor = this.getBlock(wx + nx, y + ny, wz + nz);

            if (blockTransp) {
              // Cull internal faces between identical transparent blocks (e.g. water-water, glass-glass)
              if (neighbor === blockId) continue;
              if (neighbor !== BLOCK.AIR && !isTransparent(neighbor)) continue;
            } else {
              if (neighbor !== BLOCK.AIR && !isTransparent(neighbor)) continue;
            }

            const vertStart = target.positions.length / 3;
            const tile = getBlockTile(blockId, face.dir);
            const { u0, u1, v0, v1 } = getTileUVs(tile);

            // Water top slightly recessed
            const isWaterTop = blockId === BLOCK.WATER && face.dir === 'top';
            const yOffset = isWaterTop ? -0.12 : 0;

            for (let i = 0; i < 4; i++) {
              const [cxOff, cyOff, czOff] = face.corners[i];
              target.positions.push(
                wx + cxOff,
                y + cyOff + (cyOff === 1 ? yOffset : 0),
                wz + czOff
              );
              target.normals.push(nx, ny, nz);
              target.colors.push(face.shade, face.shade, face.shade);
            }

            target.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
            target.indices.push(
              vertStart,
              vertStart + 1,
              vertStart + 2,
              vertStart,
              vertStart + 2,
              vertStart + 3
            );
          }
        }
      }
    }

    this.disposeChunkMeshes(chunk);

    if (opaque.positions.length > 0) {
      chunk.opaqueMesh = this.createMesh(opaque, this.opaqueMaterial);
      this.scene.add(chunk.opaqueMesh);
    }

    if (water.positions.length > 0) {
      chunk.waterMesh = this.createMesh(water, this.waterMaterial);
      chunk.waterMesh.renderOrder = 1;
      this.scene.add(chunk.waterMesh);
    }

    if (glass.positions.length > 0) {
      chunk.glassMesh = this.createMesh(glass, this.glassMaterial);
      chunk.glassMesh.renderOrder = 2;
      this.scene.add(chunk.glassMesh);
    }
  }

  createMesh(data, material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
    geometry.setIndex(data.indices);
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }

  disposeChunkMeshes(chunk) {
    if (chunk.opaqueMesh) {
      this.scene.remove(chunk.opaqueMesh);
      chunk.opaqueMesh.geometry.dispose();
      chunk.opaqueMesh = null;
    }
    if (chunk.waterMesh) {
      this.scene.remove(chunk.waterMesh);
      chunk.waterMesh.geometry.dispose();
      chunk.waterMesh = null;
    }
    if (chunk.glassMesh) {
      this.scene.remove(chunk.glassMesh);
      chunk.glassMesh.geometry.dispose();
      chunk.glassMesh = null;
    }
  }

  updateAround(playerX, playerZ) {
    const pcx = World.worldToChunk(Math.floor(playerX));
    const pcz = World.worldToChunk(Math.floor(playerZ));

    const needed = new Set();
    for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
      for (let dz = -RENDER_DISTANCE; dz <= RENDER_DISTANCE; dz++) {
        if (dx * dx + dz * dz > RENDER_DISTANCE * RENDER_DISTANCE + 2) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = World.chunkKey(cx, cz);
        needed.add(key);
        if (!this.chunks.has(key)) {
          this.generateChunk(cx, cz);
          this.dirtyChunks.add(key);
          this.dirtyChunks.add(World.chunkKey(cx - 1, cz));
          this.dirtyChunks.add(World.chunkKey(cx + 1, cz));
          this.dirtyChunks.add(World.chunkKey(cx, cz - 1));
          this.dirtyChunks.add(World.chunkKey(cx, cz + 1));
        }
      }
    }

    // Unload distant chunks
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.disposeChunkMeshes(chunk);
        this.chunks.delete(key);
        this.dirtyChunks.delete(key);
      }
    }

    // Rebuild dirty chunks (cap per frame to keep framerate smooth)
    let built = 0;
    for (const key of this.dirtyChunks) {
      const chunk = this.chunks.get(key);
      this.dirtyChunks.delete(key);
      if (chunk) {
        this.buildChunkMesh(chunk);
        built++;
        if (built >= 4) break;
      }
    }
  }

  buildInitialChunks(centerX, centerZ) {
    const pcx = World.worldToChunk(Math.floor(centerX));
    const pcz = World.worldToChunk(Math.floor(centerZ));
    for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx++) {
      for (let dz = -RENDER_DISTANCE; dz <= RENDER_DISTANCE; dz++) {
        if (dx * dx + dz * dz > RENDER_DISTANCE * RENDER_DISTANCE + 2) continue;
        this.generateChunk(pcx + dx, pcz + dz);
      }
    }
    for (const chunk of this.chunks.values()) {
      this.buildChunkMesh(chunk);
    }
  }

  clearAll() {
    for (const chunk of this.chunks.values()) {
      this.disposeChunkMeshes(chunk);
    }
    this.chunks.clear();
    this.dirtyChunks.clear();
    this.edits.clear();
    this.waterQueue.clear();
    this.waterLevels.clear();
    this.waterTickTimer = 0;
  }

  serializeEdits() {
    return JSON.stringify({
      seed: this.seed,
      edits: Array.from(this.edits.entries()),
    });
  }

  loadEdits(raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed.seed === 'number') {
        this.seed = parsed.seed;
        this.noise = new SeededNoise(this.seed);
      }
      if (Array.isArray(parsed.edits)) {
        this.edits = new Map(parsed.edits);
      }
      return true;
    } catch {
      return false;
    }
  }
}
