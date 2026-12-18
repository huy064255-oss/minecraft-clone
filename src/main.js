import * as THREE from 'three';
import { BLOCK, BLOCK_DATA, HOTBAR_BLOCKS, getBlockTile } from './blocks.js';
import { Player } from './player.js';
import { raycastVoxel } from './raycast.js';
import { createTextureAtlas, drawTileIcon } from './textures.js';
import { CHUNK_HEIGHT, World } from './world.js';

const SAVE_KEY = 'voxelcraft_save_v1';

// DOM Elements
const container = document.getElementById('game-container');
const overlay = document.getElementById('overlay');
const btnPlay = document.getElementById('btn-play');
const btnReset = document.getElementById('btn-reset');
const saveStatus = document.getElementById('save-status');
const crosshair = document.getElementById('crosshair');
const hotbarEl = document.getElementById('hotbar');
const blockToast = document.getElementById('block-toast');
const debugHud = document.getElementById('debug-hud');
const debugFps = document.getElementById('debug-fps');
const debugPos = document.getElementById('debug-pos');
const debugChunk = document.getElementById('debug-chunk');
const debugTarget = document.getElementById('debug-target');
const debugMode = document.getElementById('debug-mode');

// Scene, Camera, Renderer
const scene = new THREE.Scene();
const SKY_COLOR = 0x87ceeb;
scene.background = new THREE.Color(SKY_COLOR);
scene.fog = new THREE.Fog(SKY_COLOR, 40, 72);

const camera = new THREE.PerspectiveCamera(
  72,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// Lighting
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x6b705c, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5e4, 0.65);
sunLight.position.set(40, 80, 30);
scene.add(sunLight);

// Texture Atlas & World
const { texture: atlasTexture, canvas: atlasCanvas } = createTextureAtlas();
const world = new World(scene, atlasTexture);

const savedRaw = localStorage.getItem(SAVE_KEY);
if (savedRaw && world.loadEdits(savedRaw)) {
  saveStatus.textContent = `Loaded saved world (Seed: ${world.seed})`;
} else {
  saveStatus.textContent = `New world ready (Seed: ${world.seed})`;
}

// Player
const player = new Player(camera, world);
world.buildInitialChunks(8, 8);
player.spawnAt(8, 8);

// Block Highlight Wireframe
const highlightGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
const highlightMat = new THREE.LineBasicMaterial({ color: 0x111111 });
const highlightMesh = new THREE.LineSegments(highlightGeo, highlightMat);
highlightMesh.visible = false;
scene.add(highlightMesh);

// Hotbar Setup
let selectedSlot = 0;
let toastTimer = null;

function buildHotbar() {
  hotbarEl.innerHTML = '';
  HOTBAR_BLOCKS.forEach((blockId, idx) => {
    const slot = document.createElement('div');
    slot.className = 'hotbar-slot' + (idx === selectedSlot ? ' active' : '');

    const keyLabel = document.createElement('span');
    keyLabel.className = 'hotbar-key';
    keyLabel.textContent = String(idx + 1);
    slot.appendChild(keyLabel);

    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = 16;
    iconCanvas.height = 16;
    const tile = getBlockTile(blockId, 'side');
    drawTileIcon(atlasCanvas, iconCanvas, tile);
    slot.appendChild(iconCanvas);

    hotbarEl.appendChild(slot);
  });
}

function selectSlot(index) {
  selectedSlot = ((index % HOTBAR_BLOCKS.length) + HOTBAR_BLOCKS.length) % HOTBAR_BLOCKS.length;
  const slots = hotbarEl.querySelectorAll('.hotbar-slot');
  slots.forEach((el, idx) => {
    el.classList.toggle('active', idx === selectedSlot);
  });

  const blockId = HOTBAR_BLOCKS[selectedSlot];
  blockToast.textContent = BLOCK_DATA[blockId].name;
  blockToast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => blockToast.classList.add('hidden'), 1400);
}

buildHotbar();

// Pointer Lock & Menu
let isLocked = false;

function setPlayingUI(playing) {
  isLocked = playing;
  overlay.classList.toggle('hidden', playing);
  crosshair.classList.toggle('hidden', !playing);
  hotbarEl.classList.toggle('hidden', !playing);
  if (!playing) {
    player.keys.clear();
  }
}

btnPlay.addEventListener('click', () => {
  renderer.domElement.requestPointerLock();
});

btnReset.addEventListener('click', () => {
  localStorage.removeItem(SAVE_KEY);
  world.clearAll();
  const newSeed = Math.floor(Math.random() * 900000) + 100000;
  world.seed = newSeed;
  world.noise = new world.noise.constructor(newSeed);
  world.buildInitialChunks(8, 8);
  player.spawnAt(8, 8);
  saveStatus.textContent = `Generated new world (Seed: ${newSeed})`;
});

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  setPlayingUI(locked);
});

document.addEventListener('mousemove', (e) => {
  if (!isLocked) return;
  player.onMouseMove(e.movementX, e.movementY);
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.code === 'F3') {
    e.preventDefault();
    debugHud.classList.toggle('hidden');
    return;
  }

  if (!isLocked) return;

  player.keys.add(e.code);

  if (e.code === 'KeyF') {
    player.flying = !player.flying;
    player.velocity.y = 0;
  }

  if (e.code.startsWith('Digit')) {
    const num = parseInt(e.code.slice(5), 10);
    if (num >= 1 && num <= 9) {
      selectSlot(num - 1);
    }
  }
});

window.addEventListener('keyup', (e) => {
  player.keys.delete(e.code);
});

window.addEventListener(
  'wheel',
  (e) => {
    if (!isLocked) return;
    if (e.deltaY > 0) selectSlot(selectedSlot + 1);
    else if (e.deltaY < 0) selectSlot(selectedSlot - 1);
  },
  { passive: true }
);

// Block Break & Place
window.addEventListener('contextmenu', (e) => e.preventDefault());

const rayDir = new THREE.Vector3();
let currentTarget = null;

function saveWorld() {
  localStorage.setItem(SAVE_KEY, world.serializeEdits());
}

window.addEventListener('mousedown', (e) => {
  if (!isLocked || !currentTarget) return;

  if (e.button === 0) {
    // Break block
    const { x, y, z, blockId } = currentTarget;
    if (!BLOCK_DATA[blockId]?.unbreakable) {
      world.setBlock(x, y, z, BLOCK.AIR);
      saveWorld();
    }
  } else if (e.button === 2) {
    // Place block
    const [nx, ny, nz] = currentTarget.normal;
    const tx = currentTarget.x + nx;
    const ty = currentTarget.y + ny;
    const tz = currentTarget.z + nz;

    if (ty >= 0 && ty < CHUNK_HEIGHT && !player.intersectsBlock(tx, ty, tz)) {
      const placeId = HOTBAR_BLOCKS[selectedSlot];
      world.setBlock(tx, ty, tz, placeId);
      saveWorld();
    }
  }
});

// Resize
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main Loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsTimer = 0;
let currentFps = 60;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = (now - lastTime) / 1000;
  lastTime = now;

  fpsFrames++;
  fpsTimer += dt;
  if (fpsTimer >= 0.5) {
    currentFps = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
  }

  if (isLocked) {
    player.update(dt);
  }

  world.updateAround(player.position.x, player.position.z);

  // Raycast for targeted block
  camera.getWorldDirection(rayDir);
  currentTarget = raycastVoxel(world, camera.position, rayDir, 6);
  if (currentTarget && isLocked) {
    highlightMesh.visible = true;
    highlightMesh.position.set(
      currentTarget.x + 0.5,
      currentTarget.y + 0.5,
      currentTarget.z + 0.5
    );
  } else {
    highlightMesh.visible = false;
  }

  // Update Debug HUD if visible
  if (!debugHud.classList.contains('hidden')) {
    const px = player.position.x.toFixed(1);
    const py = player.position.y.toFixed(1);
    const pz = player.position.z.toFixed(1);
    const cx = World.worldToChunk(Math.floor(player.position.x));
    const cz = World.worldToChunk(Math.floor(player.position.z));

    debugFps.textContent = `FPS: ${currentFps}`;
    debugPos.textContent = `XYZ: ${px} / ${py} / ${pz}`;
    debugChunk.textContent = `Chunk: ${cx}, ${cz} (${world.chunks.size} loaded)`;
    debugTarget.textContent = currentTarget
      ? `Target: ${BLOCK_DATA[currentTarget.blockId].name} (${currentTarget.x}, ${currentTarget.y}, ${currentTarget.z})`
      : 'Target: None';
    debugMode.textContent = `Mode: ${player.flying ? 'Flying' : player.inWater ? 'Swimming' : 'Walking'}`;
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
