import * as THREE from 'three';
import {
  BLOCK,
  BLOCK_DATA,
  DEFAULT_HOTBAR_BLOCKS,
  INVENTORY_BLOCKS,
  getBlockTile,
} from './blocks.js';
import { Player } from './player.js';
import { raycastVoxel } from './raycast.js';
import { createTextureAtlas, drawTileIcon } from './textures.js';
import { CHUNK_HEIGHT, World } from './world.js';

const SAVE_KEY = 'voxelcraft_save_v1';
const HOTBAR_SAVE_KEY = 'voxelcraft_hotbar_v1';

const SPLASH_LINES = [
  'Three.js Edition!',
  '100% Procedural Textures!',
  'Press E for Inventory!',
  'Chunked Voxel Engine!',
  'Now with 3D Panorama!',
  'Dig, Build, Explore!',
];

// DOM Elements
const container = document.getElementById('game-container');
const mainMenu = document.getElementById('main-menu');
const pauseMenu = document.getElementById('pause-menu');
const inventoryMenu = document.getElementById('inventory-menu');
const controlsPanel = document.getElementById('controls-panel');
const splashTextEl = document.getElementById('splash-text');
const saveStatus = document.getElementById('save-status');

const btnMenuPlay = document.getElementById('btn-menu-play');
const btnMenuNew = document.getElementById('btn-menu-new');
const btnMenuControls = document.getElementById('btn-menu-controls');
const btnResume = document.getElementById('btn-resume');
const btnPauseNew = document.getElementById('btn-pause-new');
const btnQuitTitle = document.getElementById('btn-quit-title');
const btnInvClose = document.getElementById('btn-inv-close');

const crosshair = document.getElementById('crosshair');
const hotbarEl = document.getElementById('hotbar');
const invGridEl = document.getElementById('inv-grid');
const invHotbarEl = document.getElementById('inv-hotbar');
const invHoverName = document.getElementById('inv-hover-name');
const blockToast = document.getElementById('block-toast');

const debugHud = document.getElementById('debug-hud');
const debugFps = document.getElementById('debug-fps');
const debugPos = document.getElementById('debug-pos');
const debugChunk = document.getElementById('debug-chunk');
const debugTarget = document.getElementById('debug-target');
const debugMode = document.getElementById('debug-mode');
const stateBadge = document.getElementById('state-badge');

// Random Splash
splashTextEl.textContent =
  SPLASH_LINES[Math.floor(Math.random() * SPLASH_LINES.length)];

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
camera.rotation.order = 'YXZ';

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
  saveStatus.textContent = `Saved world ready (Seed: ${world.seed})`;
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

// Hotbar & Inventory State
let hotbarBlocks = [...DEFAULT_HOTBAR_BLOCKS];
try {
  const savedHotbar = JSON.parse(localStorage.getItem(HOTBAR_SAVE_KEY) || 'null');
  if (Array.isArray(savedHotbar) && savedHotbar.length === 9) {
    hotbarBlocks = savedHotbar;
  }
} catch {
  // Use defaults
}

let selectedSlot = 0;
let toastTimer = null;

function createBlockIconCanvas(blockId) {
  const iconCanvas = document.createElement('canvas');
  iconCanvas.width = 16;
  iconCanvas.height = 16;
  const tile = getBlockTile(blockId, 'side');
  drawTileIcon(atlasCanvas, iconCanvas, tile);
  return iconCanvas;
}

function buildHotbar() {
  hotbarEl.innerHTML = '';
  hotbarBlocks.forEach((blockId, idx) => {
    const slot = document.createElement('div');
    slot.className = 'hotbar-slot' + (idx === selectedSlot ? ' active' : '');

    const keyLabel = document.createElement('span');
    keyLabel.className = 'hotbar-key';
    keyLabel.textContent = String(idx + 1);
    slot.appendChild(keyLabel);

    slot.appendChild(createBlockIconCanvas(blockId));
    hotbarEl.appendChild(slot);
  });
}

function buildInventoryUI() {
  invGridEl.innerHTML = '';
  INVENTORY_BLOCKS.forEach((blockId) => {
    const slot = document.createElement('div');
    slot.className = 'inv-slot';
    slot.title = BLOCK_DATA[blockId].name;
    slot.appendChild(createBlockIconCanvas(blockId));

    slot.addEventListener('mouseenter', () => {
      invHoverName.textContent = BLOCK_DATA[blockId].name;
    });

    slot.addEventListener('click', () => {
      hotbarBlocks[selectedSlot] = blockId;
      localStorage.setItem(HOTBAR_SAVE_KEY, JSON.stringify(hotbarBlocks));
      buildHotbar();
      buildInventoryHotbar();
      invHoverName.textContent = `Equipped ${BLOCK_DATA[blockId].name} -> Slot ${selectedSlot + 1}`;
    });

    invGridEl.appendChild(slot);
  });

  buildInventoryHotbar();
}

function buildInventoryHotbar() {
  invHotbarEl.innerHTML = '';
  hotbarBlocks.forEach((blockId, idx) => {
    const slot = document.createElement('div');
    slot.className = 'inv-slot' + (idx === selectedSlot ? ' active-slot' : '');
    slot.title = `Slot ${idx + 1}: ${BLOCK_DATA[blockId].name}`;
    slot.appendChild(createBlockIconCanvas(blockId));

    slot.addEventListener('mouseenter', () => {
      invHoverName.textContent = `Slot ${idx + 1}: ${BLOCK_DATA[blockId].name}`;
    });

    slot.addEventListener('click', () => {
      selectSlot(idx, false);
      buildInventoryHotbar();
    });

    invHotbarEl.appendChild(slot);
  });
}

function selectSlot(index, showToast = true) {
  selectedSlot = ((index % hotbarBlocks.length) + hotbarBlocks.length) % hotbarBlocks.length;
  const slots = hotbarEl.querySelectorAll('.hotbar-slot');
  slots.forEach((el, idx) => {
    el.classList.toggle('active', idx === selectedSlot);
  });

  if (showToast) {
    const blockId = hotbarBlocks[selectedSlot];
    blockToast.textContent = BLOCK_DATA[blockId].name;
    blockToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => blockToast.classList.add('hidden'), 1400);
  }
}

buildHotbar();
buildInventoryUI();

// Game State Management: 'menu' | 'playing' | 'paused' | 'inventory'
let gameState = 'menu';
let panoramaYaw = 0;

function setGameState(nextState) {
  gameState = nextState;
  mainMenu.classList.toggle('hidden', nextState !== 'menu');
  pauseMenu.classList.toggle('hidden', nextState !== 'paused');
  inventoryMenu.classList.toggle('hidden', nextState !== 'inventory');

  const showHud = nextState === 'playing';
  crosshair.classList.toggle('hidden', !showHud);
  hotbarEl.classList.toggle('hidden', !showHud && nextState !== 'inventory');

  if (nextState !== 'playing') {
    player.clearKeys();
    stateBadge.classList.add('hidden');
  }
  if (nextState === 'inventory') {
    buildInventoryHotbar();
    invHoverName.textContent = 'Select a block';
  }
}

function startOrResumeGame() {
  setGameState('playing');
  player.syncCamera();
  renderer.domElement.requestPointerLock();
}

function regenerateWorld() {
  localStorage.removeItem(SAVE_KEY);
  world.clearAll();
  const newSeed = Math.floor(Math.random() * 900000) + 100000;
  world.seed = newSeed;
  world.noise = new world.noise.constructor(newSeed);
  world.buildInitialChunks(8, 8);
  player.spawnAt(8, 8);
  saveStatus.textContent = `Generated new world (Seed: ${newSeed})`;
}

// Menu Event Listeners
btnMenuPlay.addEventListener('click', startOrResumeGame);

btnMenuNew.addEventListener('click', () => {
  regenerateWorld();
});

btnMenuControls.addEventListener('click', () => {
  controlsPanel.classList.toggle('hidden');
});

btnResume.addEventListener('click', startOrResumeGame);

btnPauseNew.addEventListener('click', () => {
  regenerateWorld();
  startOrResumeGame();
});

btnQuitTitle.addEventListener('click', () => {
  saveWorld();
  setGameState('menu');
});

btnInvClose.addEventListener('click', startOrResumeGame);

// Pointer Lock Handling
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === renderer.domElement;
  if (locked) {
    setGameState('playing');
  } else if (gameState === 'playing') {
    // Esc or browser unlocked pointer while playing -> Pause menu
    setGameState('paused');
  }
});

document.addEventListener('mousemove', (e) => {
  if (gameState !== 'playing') return;
  player.onMouseMove(e.movementX, e.movementY);
});

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (e.code === 'F3') {
    e.preventDefault();
    debugHud.classList.toggle('hidden');
    return;
  }

  if (e.code === 'KeyE') {
    if (gameState === 'playing') {
      e.preventDefault();
      setGameState('inventory');
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      return;
    } else if (gameState === 'inventory') {
      e.preventDefault();
      startOrResumeGame();
      return;
    }
  }

  if (e.code === 'Escape' && gameState === 'inventory') {
    e.preventDefault();
    setGameState('paused');
    return;
  }

  if (gameState !== 'playing') return;

  player.onKeyDown(e.code);

  if (e.code.startsWith('Digit')) {
    const num = parseInt(e.code.slice(5), 10);
    if (num >= 1 && num <= 9) {
      selectSlot(num - 1);
    }
  }
});

window.addEventListener('keyup', (e) => {
  player.onKeyUp(e.code);
});

window.addEventListener(
  'wheel',
  (e) => {
    if (gameState !== 'playing') return;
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
  if (gameState !== 'playing' || !currentTarget) return;

  if (e.button === 0) {
    const { x, y, z, blockId } = currentTarget;
    if (!BLOCK_DATA[blockId]?.unbreakable) {
      world.setBlock(x, y, z, BLOCK.AIR);
      saveWorld();
    }
  } else if (e.button === 2) {
    const [nx, ny, nz] = currentTarget.normal;
    const tx = currentTarget.x + nx;
    const ty = currentTarget.y + ny;
    const tz = currentTarget.z + nz;

    if (ty >= 0 && ty < CHUNK_HEIGHT && !player.intersectsBlock(tx, ty, tz)) {
      const placeId = hotbarBlocks[selectedSlot];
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

setGameState('menu');

const WATER_COLOR = 0x1b4d89;

function updateEnvironmentAndFov(dt) {
  const targetFov = gameState === 'playing' && player.sprinting ? 82 : 72;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 12);
    camera.updateProjectionMatrix();
  }

  const underwater = gameState === 'playing' && player.headInWater;
  const targetColor = underwater ? WATER_COLOR : SKY_COLOR;
  if (scene.background.getHex() !== targetColor) {
    scene.background.setHex(targetColor);
    scene.fog.color.setHex(targetColor);
    scene.fog.near = underwater ? 2 : 40;
    scene.fog.far = underwater ? 22 : 72;
  }

  if (gameState === 'playing') {
    const badges = [];
    if (player.flying) badges.push('FLYING');
    if (player.inWater) badges.push('SWIMMING');
    if (player.sprinting) badges.push('SPRINTING');
    if (badges.length > 0) {
      stateBadge.textContent = badges.join(' • ');
      stateBadge.classList.remove('hidden');
    } else {
      stateBadge.classList.add('hidden');
    }
  }
}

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

  if (gameState === 'menu') {
    // 3D Panorama camera slowly orbiting over the voxel world
    panoramaYaw += dt * 0.1;
    const surface = world.getSurfaceHeight(8, 8);
    camera.position.set(8.5, Math.max(38, surface + 14) + Math.sin(panoramaYaw * 1.5) * 1.2, 8.5);
    camera.rotation.y = panoramaYaw;
    camera.rotation.x = -0.26;
    world.updateAround(8.5, 8.5);
  } else if (gameState === 'playing') {
    player.update(dt);
    world.updateAround(player.position.x, player.position.z);
  }

  updateEnvironmentAndFov(dt);

  // Raycast for targeted block
  if (gameState === 'playing') {
    camera.getWorldDirection(rayDir);
    currentTarget = raycastVoxel(world, camera.position, rayDir, 6);
    if (currentTarget) {
      highlightMesh.visible = true;
      highlightMesh.position.set(
        currentTarget.x + 0.5,
        currentTarget.y + 0.5,
        currentTarget.z + 0.5
      );
    } else {
      highlightMesh.visible = false;
    }
  } else {
    highlightMesh.visible = false;
    currentTarget = null;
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
    const modeLabel = player.flying
      ? player.sprinting
        ? 'Flying (Fast)'
        : 'Flying'
      : player.inWater
      ? player.sprinting
        ? 'Swimming (Fast)'
        : 'Swimming'
      : player.sprinting
      ? 'Sprinting'
      : 'Walking';
    debugMode.textContent = `Mode: ${modeLabel}`;
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
