import * as THREE from 'three';
import {
  BLOCK,
  BLOCK_DATA,
  INVENTORY_BLOCKS,
  getBlockDrop,
  getBlockTile,
  isPlaceableBlock,
} from './blocks.js';
import { CloudSaveSync } from './cloudSave.js?v=14';
import { executeChatCommand } from './commands.js';
import { GitHubAuth } from './githubAuth.js?v=14';
import {
  ARMOR_SLOTS,
  HOTBAR_SIZE,
  MAX_STACK,
  MAIN_INV_SIZE,
  SurvivalInventory,
} from './inventory.js';
import { MultiplayerManager } from './multiplayer.js';
import { GAME_MODES, Player } from './player.js';
import { raycastVoxel } from './raycast.js';
import { WorldStorage } from './storage.js';
import { createTextureAtlas, drawTileIcon } from './textures.js';
import { CHUNK_HEIGHT, World } from './world.js';

const HOTBAR_SAVE_KEY = 'voxelcraft_hotbar_v1';
const MODE_SAVE_KEY = 'voxelcraft_mode_v1';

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
const deathMenu = document.getElementById('death-menu');
const worldsMenu = document.getElementById('worlds-menu');
const mpMenu = document.getElementById('mp-menu');
const ghMenu = document.getElementById('gh-menu');
const deathReasonEl = document.getElementById('death-reason');
const controlsPanel = document.getElementById('controls-panel');
const splashTextEl = document.getElementById('splash-text');
const saveStatus = document.getElementById('save-status');

const btnMenuPlay = document.getElementById('btn-menu-play');
const btnMenuWorlds = document.getElementById('btn-menu-worlds');
const btnMenuMp = document.getElementById('btn-menu-mp');
const btnMenuMode = document.getElementById('btn-menu-mode');
const btnMenuControls = document.getElementById('btn-menu-controls');
const btnResume = document.getElementById('btn-resume');
const btnPauseMode = document.getElementById('btn-pause-mode');
const btnPauseMp = document.getElementById('btn-pause-mp');
const btnQuitTitle = document.getElementById('btn-quit-title');
const btnInvClose = document.getElementById('btn-inv-close');
const btnRespawn = document.getElementById('btn-respawn');
const btnDeathTitle = document.getElementById('btn-death-title');

const inputWorldName = document.getElementById('input-world-name');
const inputWorldSeed = document.getElementById('input-world-seed');
const btnCreateWorld = document.getElementById('btn-create-world');
const worldsListEl = document.getElementById('worlds-list');
const inputImportWorld = document.getElementById('input-import-world');
const btnWorldsImport = document.getElementById('btn-worlds-import');
const btnWorldsSync = document.getElementById('btn-worlds-sync');
const btnWorldsBack = document.getElementById('btn-worlds-back');

const inputPlayerName = document.getElementById('input-player-name');
const btnMpHost = document.getElementById('btn-mp-host');
const mpRoomDisplay = document.getElementById('mp-room-display');
const mpRoomCodeEl = document.getElementById('mp-room-code');
const btnMpCopy = document.getElementById('btn-mp-copy');
const inputRoomCode = document.getElementById('input-room-code');
const btnMpJoin = document.getElementById('btn-mp-join');
const mpStatusEl = document.getElementById('mp-status');
const btnMpDisconnect = document.getElementById('btn-mp-disconnect');
const btnMpBack = document.getElementById('btn-mp-back');

const mpBadge = document.getElementById('mp-badge');
const chatBox = document.getElementById('chat-box');
const chatMessagesEl = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');

const ghUserBadge = document.getElementById('gh-user-badge');
const ghAvatarEl = document.getElementById('gh-avatar');
const ghUsernameEl = document.getElementById('gh-username');
const btnGhLogout = document.getElementById('btn-gh-logout');
const btnMenuGh = document.getElementById('btn-menu-gh');
const btnGhOauthLogin = document.getElementById('btn-gh-oauth-login');
const ghStatusEl = document.getElementById('gh-status');
const btnGhBack = document.getElementById('btn-gh-back');

const crosshair = document.getElementById('crosshair');
const miningBarEl = document.getElementById('mining-bar');
const miningFillEl = document.getElementById('mining-fill');
const statusBarsEl = document.getElementById('status-bars');
const armorBarEl = document.getElementById('armor-bar');
const healthBarEl = document.getElementById('health-bar');
const oxygenBarEl = document.getElementById('oxygen-bar');
const hotbarEl = document.getElementById('hotbar');
const invTitleEl = document.getElementById('inv-title');
const creativeBodyEl = document.getElementById('creative-body');
const creativePaletteEl = document.getElementById('creative-palette');
const survivalBodyEl = document.getElementById('survival-body');
const invArmorSlotsEl = document.getElementById('inv-armor-slots');
const invDefenseEl = document.getElementById('inv-defense');
const invCraftGridEl = document.getElementById('inv-craft-grid');
const invCraftOutEl = document.getElementById('inv-craft-out');
const invGridEl = document.getElementById('inv-grid');
const invHotbarEl = document.getElementById('inv-hotbar');
const invHoverName = document.getElementById('inv-hover-name');
const heldItemEl = document.getElementById('held-item');
const blockToast = document.getElementById('block-toast');

const debugHud = document.getElementById('debug-hud');
const debugLeftEl = document.getElementById('debug-left');
const debugRightEl = document.getElementById('debug-right');
const stateBadge = document.getElementById('state-badge');

// Mobile Touch Elements
const mobileControlsEl = document.getElementById('mobile-controls');
const touchJoystickEl = document.getElementById('touch-joystick');
const touchStickThumbEl = document.getElementById('touch-stick-thumb');
const btnTouchPause = document.getElementById('btn-touch-pause');
const btnTouchInv = document.getElementById('btn-touch-inv');
const btnTouchMode = document.getElementById('btn-touch-mode');
const btnTouchChat = document.getElementById('btn-touch-chat');
const btnTouchFly = document.getElementById('btn-touch-fly');
const btnTouchSprint = document.getElementById('btn-touch-sprint');
const btnTouchBreak = document.getElementById('btn-touch-break');
const btnTouchPlace = document.getElementById('btn-touch-place');
const btnTouchDescend = document.getElementById('btn-touch-descend');
const btnTouchJump = document.getElementById('btn-touch-jump');

const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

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

// Detect GPU / WebGL renderer string once for F3
let gpuRenderer = 'WebGL';
try {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg) {
    gpuRenderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gpuRenderer;
  }
} catch {
  // Ignore if blocked by browser privacy settings
}

function getFacingInfo(yawRad, pitchRad) {
  const degYaw = ((-(yawRad * 180) / Math.PI) % 360 + 360) % 360;
  const degPitch = ((-pitchRad * 180) / Math.PI).toFixed(1);
  let cardinal = 'North (-Z)';
  if (degYaw >= 45 && degYaw < 135) cardinal = 'East (+X)';
  else if (degYaw >= 135 && degYaw < 225) cardinal = 'South (+Z)';
  else if (degYaw >= 225 && degYaw < 315) cardinal = 'West (-X)';
  return `${cardinal} (${degYaw.toFixed(1)} / ${degPitch})`;
}

function renderDebugLines(containerEl, lines) {
  containerEl.innerHTML = '';
  for (const text of lines) {
    const div = document.createElement('div');
    div.className = 'debug-line';
    div.textContent = text;
    containerEl.appendChild(div);
  }
}

function updateDebugHud() {
  const x = player.position.x;
  const y = player.position.y;
  const z = player.position.z;
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const bz = Math.floor(z);
  const cx = World.worldToChunk(bx);
  const cz = World.worldToChunk(bz);
  const lx = World.localCoord(bx);
  const lz = World.localCoord(bz);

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

  const leftLines = [
    `VoxelCraft 1.0 (Three.js r${THREE.REVISION})`,
    `${currentFps} fps • ${renderer.info.render.calls} draw calls • ${renderer.info.render.triangles} tris`,
    `Chunks: ${world.chunks.size} loaded • Seed: ${world.seed}`,
    `XYZ: ${x.toFixed(3)} / ${y.toFixed(5)} / ${z.toFixed(3)}`,
    `Block: ${bx} ${by} ${bz} [${lx} ${by} ${lz}]`,
    `Chunk: ${cx} ${cz}`,
    `Facing: ${getFacingInfo(player.yaw, player.pitch)}`,
    `Mode: ${formatModeName(player.gameMode)} (${modeLabel})`,
  ];

  const mem = performance.memory
    ? `${Math.round(performance.memory.usedJSHeapSize / 1048576)} / ${Math.round(
        performance.memory.jsHeapSizeLimit / 1048576
      )} MB`
    : 'N/A';

  const rightLines = [
    `Client: ${navigator.platform || 'Web'} (${isTouchDevice ? 'Touch' : 'Desktop'})`,
    `Display: ${window.innerWidth}x${window.innerHeight} @ ${window.devicePixelRatio.toFixed(1)}x`,
    `GPU: ${gpuRenderer.slice(0, 42)}`,
    `Mem: ${mem}`,
    `Account: ${ghAuth.user ? `@${ghAuth.user.login}` : 'Guest'}`,
    `Multiplayer: ${mp.isConnected ? `VC-${mp.roomCode} (${mp.playerCount} online)` : 'Offline'}`,
    currentTarget
      ? `Targeted Block: ${currentTarget.x}, ${currentTarget.y}, ${currentTarget.z} (${BLOCK_DATA[currentTarget.blockId].name})`
      : 'Targeted Block: None',
  ];

  renderDebugLines(debugLeftEl, leftLines);
  renderDebugLines(debugRightEl, rightLines);
}

// Lighting
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x6b705c, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5e4, 0.65);
sunLight.position.set(40, 80, 30);
scene.add(sunLight);

// Texture Atlas, Storage, Inventory & World
const { texture: atlasTexture, canvas: atlasCanvas } = createTextureAtlas();
const storage = new WorldStorage();
const inventory = new SurvivalInventory();
const world = new World(scene, atlasTexture);

function loadWorldIntoScene(seed, editsArray, worldId = null) {
  world.clearAll();
  world.seed = seed;
  world.noise = new world.noise.constructor(seed);
  world.edits = new Map(Array.isArray(editsArray) ? editsArray : []);
  world.buildInitialChunks(8, 8);
  inventory.loadForWorld(worldId || storage.getActiveWorld()?.id || 'mp_guest');
}

const activeSave = storage.getActiveWorld();
loadWorldIntoScene(activeSave.seed, activeSave.edits, activeSave.id);
saveStatus.textContent = `Active World: "${activeSave.name}" (Seed: ${activeSave.seed})`;

// GitHub Auth & Cloud Sync
const ghAuth = new GitHubAuth();
const cloudSave = new CloudSaveSync();

function getLocalPlayerName() {
  return ghAuth.user?.login || inputPlayerName.value.trim() || 'Player';
}

function scheduleCloudPush() {
  if (!ghAuth.getToken() || mp.role === 'client') return;
  cloudSave.schedulePush(
    () => ghAuth.getToken(),
    () => storage.exportCloudPayload(),
    () => {
      if (ghAuth.user) {
        saveStatus.textContent = `Active World: "${storage.getActiveWorld()?.name}" • Synced to @${ghAuth.user.login}`;
      }
    },
    (err) => {
      if (String(err.message).includes('403') || String(err.message).includes('404')) {
        saveStatus.textContent = 'Re-sign in with GitHub to grant Cloud Save permission.';
      }
    }
  );
}

async function syncWithGitHubCloud(pushAfterMerge = true) {
  const token = ghAuth.getToken();
  if (!token) return;

  saveStatus.textContent = 'Syncing worlds with GitHub...';
  try {
    const cloud = await cloudSave.pull(token);
    if (cloud && storage.mergeCloudPayload(cloud)) {
      const active = storage.getActiveWorld();
      loadWorldIntoScene(active.seed, active.edits, active.id);
      player.spawnAt(8, 8);
      buildHotbar();
      if (gameState === 'worlds') renderWorldsList();
    }
    if (pushAfterMerge) {
      await cloudSave.push(token, storage.exportCloudPayload());
    }
    const active = storage.getActiveWorld();
    saveStatus.textContent = `Active World: "${active.name}" • Synced to @${ghAuth.user.login}`;
  } catch (err) {
    saveStatus.textContent = `Cloud sync paused: ${err.message} (Sign out & back in if needed)`;
  }
}

function updateGitHubUI() {
  if (ghAuth.user) {
    ghAvatarEl.src = ghAuth.user.avatarUrl;
    ghUsernameEl.textContent = `@${ghAuth.user.login}${ghAuth.user.authenticated ? ' ✓' : ''}`;
    ghUserBadge.classList.remove('hidden');
    btnMenuGh.classList.add('hidden');
    btnWorldsSync.classList.toggle('hidden', !ghAuth.getToken());
    inputPlayerName.value = ghAuth.user.login;
  } else {
    ghUserBadge.classList.add('hidden');
    btnMenuGh.classList.remove('hidden');
    btnWorldsSync.classList.add('hidden');
  }
}

updateGitHubUI();
if (ghAuth.getToken()) {
  syncWithGitHubCloud(false);
}

// Handle GitHub OAuth redirect callback (?code=...&state=...)
ghAuth
  .handleOAuthCallback()
  .then((user) => {
    if (user) {
      updateGitHubUI();
      syncWithGitHubCloud(true);
    }
  })
  .catch((err) => {
    ghStatusEl.textContent = err.message;
    ghStatusEl.style.color = '#fca5a5';
    setGameState('gh');
  });

// Player
const player = new Player(camera, world);
player.getDefense = () => inventory.getTotalDefense();
const savedMode = localStorage.getItem(MODE_SAVE_KEY);
if (savedMode && GAME_MODES.includes(savedMode)) {
  player.setGameMode(savedMode);
}
player.spawnAt(8, 8);

// Multiplayer Manager
let mpReturnState = 'menu';

function appendChatLine(sender, text) {
  const line = document.createElement('div');
  line.className = 'chat-line';
  line.textContent = sender === 'System' ? `* ${text}` : `<${sender}> ${text}`;
  chatMessagesEl.appendChild(line);
  while (chatMessagesEl.children.length > 8) {
    chatMessagesEl.removeChild(chatMessagesEl.firstChild);
  }
  chatBox.classList.remove('hidden');
}

function updateMpBadge() {
  if (mp.isConnected && gameState === 'playing') {
    mpBadge.textContent = `Room VC-${mp.roomCode} • ${mp.playerCount} online`;
    mpBadge.classList.remove('hidden');
  } else {
    mpBadge.classList.add('hidden');
  }
}

const mp = new MultiplayerManager(scene, {
  onStatus: (text, isError = false) => {
    mpStatusEl.textContent = text;
    mpStatusEl.style.color = isError ? '#fca5a5' : '#93c5fd';
  },
  onRoomReady: (code) => {
    mpRoomCodeEl.textContent = `VC-${code}`;
    mpRoomDisplay.classList.remove('hidden');
    btnMpDisconnect.classList.remove('hidden');
    updateMpBadge();
  },
  onJoined: () => {
    btnMpDisconnect.classList.remove('hidden');
    startOrResumeGame();
  },
  onWorldInit: (seed, edits) => {
    loadWorldIntoScene(seed, edits);
    player.spawnAt(8, 8);
  },
  onRemoteBlock: (x, y, z, blockId) => {
    world.setBlock(x, y, z, blockId);
  },
  onChat: (sender, text) => {
    appendChatLine(sender, text);
  },
  onPeerCountChange: () => {
    updateMpBadge();
  },
});

function formatModeName(mode) {
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

function updateModeButtons() {
  const label = `Game Mode: ${formatModeName(player.gameMode)}`;
  btnMenuMode.textContent = label;
  btnPauseMode.textContent = label;
}

function cycleGameMode(showToast = false) {
  const idx = GAME_MODES.indexOf(player.gameMode);
  const next = GAME_MODES[(idx + 1) % GAME_MODES.length];
  player.setGameMode(next);
  localStorage.setItem(MODE_SAVE_KEY, next);
  updateModeButtons();
  updateHudVisibility();
  if (showToast) {
    blockToast.textContent = `Game Mode: ${formatModeName(next)}`;
    blockToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => blockToast.classList.add('hidden'), 1400);
  }
}

updateModeButtons();

// Block Highlight Wireframe & Mining Overlay
const highlightGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
const highlightMat = new THREE.LineBasicMaterial({ color: 0x111111 });
const highlightMesh = new THREE.LineSegments(highlightGeo, highlightMat);
highlightMesh.visible = false;
scene.add(highlightMesh);

const miningOverlayGeo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
const miningOverlayMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0,
  depthWrite: false,
});
const miningOverlayMesh = new THREE.Mesh(miningOverlayGeo, miningOverlayMat);
miningOverlayMesh.visible = false;
scene.add(miningOverlayMesh);

// Hotbar & Survival Inventory UI
let selectedSlot = 0;
let toastTimer = null;

function createItemVisual(stack) {
  const frag = document.createDocumentFragment();
  if (!stack) return frag;

  const info = BLOCK_DATA[stack.id];
  if (info?.icon) {
    const emoji = document.createElement('span');
    emoji.className = 'slot-emoji';
    emoji.textContent = info.icon;
    frag.appendChild(emoji);
  } else {
    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = 16;
    iconCanvas.height = 16;
    const tile = getBlockTile(stack.id, 'side');
    drawTileIcon(atlasCanvas, iconCanvas, tile);
    frag.appendChild(iconCanvas);
  }

  if (stack.count > 1) {
    const countEl = document.createElement('span');
    countEl.className = 'slot-count';
    countEl.textContent = String(stack.count);
    frag.appendChild(countEl);
  }
  return frag;
}

function saveInventory() {
  if (mp.role === 'client') return;
  const active = storage.getActiveWorld();
  if (active) {
    inventory.saveForWorld(active.id);
    scheduleCloudPush();
  }
}

function buildHotbar() {
  hotbarEl.innerHTML = '';
  for (let idx = 0; idx < HOTBAR_SIZE; idx++) {
    const slot = document.createElement('div');
    slot.className = 'hotbar-slot' + (idx === selectedSlot ? ' active' : '');

    const keyLabel = document.createElement('span');
    keyLabel.className = 'hotbar-key';
    keyLabel.textContent = String(idx + 1);
    slot.appendChild(keyLabel);

    const stack = inventory.slots[idx];
    if (stack) {
      slot.appendChild(createItemVisual(stack));
    }
    slot.addEventListener('pointerdown', (e) => {
      if (gameState === 'playing') {
        e.stopPropagation();
        selectSlot(idx);
      }
    });
    hotbarEl.appendChild(slot);
  }
}

function renderHeldItem() {
  heldItemEl.innerHTML = '';
  if (inventory.held && gameState === 'inventory') {
    heldItemEl.appendChild(createItemVisual(inventory.held));
    heldItemEl.classList.remove('hidden');
  } else {
    heldItemEl.classList.add('hidden');
  }
}

function handleSlotClick(getStack, setStack, isRightClick, allowedArmorSlot = null) {
  const current = getStack();
  const held = inventory.held;

  // Armor slot restriction
  if (allowedArmorSlot && held) {
    if (BLOCK_DATA[held.id]?.armorSlot !== allowedArmorSlot) return;
  }

  if (!isRightClick) {
    if (!held && current) {
      inventory.held = current;
      setStack(null);
    } else if (held && !current) {
      setStack(held);
      inventory.held = null;
    } else if (held && current) {
      const maxStack = BLOCK_DATA[held.id]?.armorSlot ? 1 : MAX_STACK;
      if (held.id === current.id && current.count < maxStack) {
        const move = Math.min(held.count, maxStack - current.count);
        current.count += move;
        held.count -= move;
        if (held.count <= 0) inventory.held = null;
      } else {
        setStack(held);
        inventory.held = current;
      }
    }
  } else {
    // Right-click: pick up half if not holding, or place 1 if holding
    if (!held && current) {
      const take = Math.ceil(current.count / 2);
      inventory.held = { id: current.id, count: take };
      current.count -= take;
      if (current.count <= 0) setStack(null);
    } else if (held) {
      const maxStack = BLOCK_DATA[held.id]?.armorSlot ? 1 : MAX_STACK;
      if (!current) {
        setStack({ id: held.id, count: 1 });
        held.count -= 1;
        if (held.count <= 0) inventory.held = null;
      } else if (current.id === held.id && current.count < maxStack) {
        current.count += 1;
        held.count -= 1;
        if (held.count <= 0) inventory.held = null;
      }
    }
  }

  saveInventory();
  buildHotbar();
  buildInventoryUI();
}

function makeInteractiveSlot(stack, placeholder, onInteract, hoverLabel) {
  const slot = document.createElement('div');
  slot.className = 'inv-slot';
  if (stack) {
    slot.appendChild(createItemVisual(stack));
  } else if (placeholder) {
    const ph = document.createElement('span');
    ph.className = 'inv-slot-placeholder';
    ph.textContent = placeholder;
    slot.appendChild(ph);
  }

  slot.addEventListener('mouseenter', () => {
    invHoverName.textContent = stack ? BLOCK_DATA[stack.id].name : hoverLabel;
  });

  slot.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onInteract(e.button === 2);
  });

  return slot;
}

function buildInventoryUI() {
  const isCreative = player.gameMode === 'creative';
  invTitleEl.textContent = isCreative ? 'Creative Inventory' : 'Survival Inventory';
  creativeBodyEl.classList.toggle('hidden', !isCreative);
  survivalBodyEl.classList.toggle('hidden', isCreative);

  if (isCreative) {
    creativePaletteEl.innerHTML = '';
    INVENTORY_BLOCKS.forEach((blockId) => {
      const slotEl = makeInteractiveSlot(
        { id: blockId, count: 1 },
        null,
        () => {
          inventory.slots[selectedSlot] = { id: blockId, count: MAX_STACK };
          saveInventory();
          buildHotbar();
          buildInventoryUI();
          invHoverName.textContent = `Equipped ${BLOCK_DATA[blockId].name} -> Slot ${selectedSlot + 1}`;
        },
        BLOCK_DATA[blockId].name
      );
      creativePaletteEl.appendChild(slotEl);
    });
  } else {
    // 1. Armor Slots
  const armorPlaceholders = { helmet: '🪖', chestplate: '🛡️', leggings: '👖', boots: '🥾' };
  invArmorSlotsEl.innerHTML = '';
  for (const key of ARMOR_SLOTS) {
    const slotEl = makeInteractiveSlot(
      inventory.armor[key],
      armorPlaceholders[key],
      (isRight) =>
        handleSlotClick(
          () => inventory.armor[key],
          (val) => {
            inventory.armor[key] = val;
          },
          isRight,
          key
        ),
      key.charAt(0).toUpperCase() + key.slice(1)
    );
    invArmorSlotsEl.appendChild(slotEl);
  }
  invDefenseEl.textContent = String(inventory.getTotalDefense());

  // 2. 2x2 Crafting Grid
  invCraftGridEl.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const slotEl = makeInteractiveSlot(
      inventory.craftGrid[i],
      null,
      (isRight) =>
        handleSlotClick(
          () => inventory.craftGrid[i],
          (val) => {
            inventory.craftGrid[i] = val;
          },
          isRight
        ),
      'Craft Slot'
    );
    invCraftGridEl.appendChild(slotEl);
  }

  // 3. Crafting Output
  const craftOut = inventory.getCraftingResult();
  invCraftOutEl.innerHTML = '';
  if (craftOut) {
    invCraftOutEl.appendChild(createItemVisual(craftOut));
  }
  invCraftOutEl.onmouseenter = () => {
    invHoverName.textContent = craftOut ? `Craft ${BLOCK_DATA[craftOut.id].name}` : 'Output';
  };
  invCraftOutEl.onmousedown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (inventory.craftOnce()) {
      saveInventory();
      buildHotbar();
      buildInventoryUI();
    }
  };

  // 4. Main Inventory (slots 9..35)
    invGridEl.innerHTML = '';
    for (let i = HOTBAR_SIZE; i < HOTBAR_SIZE + MAIN_INV_SIZE; i++) {
      const slotEl = makeInteractiveSlot(
        inventory.slots[i],
        null,
        (isRight) =>
          handleSlotClick(
            () => inventory.slots[i],
            (val) => {
              inventory.slots[i] = val;
            },
            isRight
          ),
        'Empty'
      );
      invGridEl.appendChild(slotEl);
    }
  }

  // 5. Hotbar inside Inventory (slots 0..8)
  invHotbarEl.innerHTML = '';
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const slotEl = makeInteractiveSlot(
      inventory.slots[i],
      null,
      (isRight) =>
        handleSlotClick(
          () => inventory.slots[i],
          (val) => {
            inventory.slots[i] = val;
          },
          isRight
        ),
      `Hotbar ${i + 1}`
    );
    if (i === selectedSlot) slotEl.classList.add('active-slot');
    invHotbarEl.appendChild(slotEl);
  }

  renderHeldItem();
}

function selectSlot(index, showToast = true) {
  selectedSlot = ((index % HOTBAR_SIZE) + HOTBAR_SIZE) % HOTBAR_SIZE;
  const slots = hotbarEl.querySelectorAll('.hotbar-slot');
  slots.forEach((el, idx) => {
    el.classList.toggle('active', idx === selectedSlot);
  });

  if (showToast) {
    const stack = inventory.slots[selectedSlot];
    blockToast.textContent = stack ? BLOCK_DATA[stack.id].name : 'Empty Hand';
    blockToast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => blockToast.classList.add('hidden'), 1400);
  }
}

buildHotbar();
buildInventoryUI();

// Game State Management: 'menu' | 'playing' | 'paused' | 'inventory' | 'dead' | 'worlds' | 'mp' | 'chat'
let gameState = 'menu';
let panoramaYaw = 0;

function updateHudVisibility() {
  const showHud = gameState === 'playing' || gameState === 'chat';
  const isSpec = player.gameMode === 'spectator';
  const hideBars = player.gameMode === 'spectator' || player.gameMode === 'creative';
  crosshair.classList.toggle('hidden', gameState !== 'playing' || isSpec);
  hotbarEl.classList.toggle('hidden', (!showHud && gameState !== 'inventory') || isSpec);
  statusBarsEl.classList.toggle('hidden', !showHud || hideBars);
  chatBox.classList.toggle('hidden', !showHud && chatMessagesEl.children.length === 0);
  chatInput.classList.toggle('hidden', gameState !== 'chat');
  mobileControlsEl.classList.toggle('hidden', !isTouchDevice || gameState !== 'playing');
  btnTouchFly.classList.toggle('hidden', player.gameMode !== 'creative');
  btnTouchFly.classList.toggle('active', player.flying);
  updateMpBadge();
}

function renderStatusBars() {
  if (player.gameMode === 'spectator') return;

  // Armor bar (only shown when wearing armor)
  const def = inventory.getTotalDefense();
  if (def > 0) {
    armorBarEl.classList.remove('hidden');
    armorBarEl.innerHTML = '';
    for (let i = 0; i < 10; i++) {
      const icon = document.createElement('span');
      icon.className = 'armor-icon' + (i < def ? ' full' : '');
      armorBarEl.appendChild(icon);
    }
  } else {
    armorBarEl.classList.add('hidden');
  }

  // 10 hearts = 20 HP
  healthBarEl.innerHTML = '';
  for (let i = 0; i < 10; i++) {
    const heart = document.createElement('span');
    const hpForHeart = player.health - i * 2;
    heart.className =
      'heart-icon' + (hpForHeart >= 2 ? ' full' : hpForHeart === 1 ? ' half' : '');
    healthBarEl.appendChild(heart);
  }

  // 10 oxygen bubbles (visible underwater or regenerating)
  if (player.headInWater || player.oxygen < player.maxOxygen) {
    oxygenBarEl.classList.remove('hidden');
    oxygenBarEl.innerHTML = '';
    const fullBubbles = Math.ceil(player.oxygen);
    for (let i = 0; i < 10; i++) {
      const bubble = document.createElement('span');
      bubble.className = 'bubble-icon' + (i < fullBubbles ? ' full' : '');
      oxygenBarEl.appendChild(bubble);
    }
  } else {
    oxygenBarEl.classList.add('hidden');
  }
}

function setGameState(nextState) {
  gameState = nextState;
  mainMenu.classList.toggle('hidden', nextState !== 'menu');
  pauseMenu.classList.toggle('hidden', nextState !== 'paused');
  inventoryMenu.classList.toggle('hidden', nextState !== 'inventory');
  deathMenu.classList.toggle('hidden', nextState !== 'dead');
  worldsMenu.classList.toggle('hidden', nextState !== 'worlds');
  mpMenu.classList.toggle('hidden', nextState !== 'mp');
  ghMenu.classList.toggle('hidden', nextState !== 'gh');

  updateHudVisibility();

  if (nextState !== 'playing') {
    player.clearKeys();
    resetMining();
    stateBadge.classList.add('hidden');
  }
  if (nextState === 'inventory') {
    buildInventoryUI();
    invHoverName.textContent = 'Empty';
  } else {
    inventory.returnCraftGridToInventory();
    saveInventory();
    buildHotbar();
    renderHeldItem();
  }
  if (nextState === 'worlds') {
    renderWorldsList();
  }
  if (nextState === 'chat') {
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
    chatInput.focus();
  }
  if (nextState === 'dead') {
    deathReasonEl.textContent = player.deathReason || 'You died';
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
  }
}

function startOrResumeGame() {
  setGameState('playing');
  player.syncCamera();
  if (!isTouchDevice && renderer.domElement.requestPointerLock) {
    try {
      renderer.domElement.requestPointerLock();
    } catch {
      // Ignore on browsers without pointer lock
    }
  }
}

function renderWorldsList() {
  worldsListEl.innerHTML = '';
  storage.worlds.forEach((w) => {
    const item = document.createElement('div');
    item.className = 'world-item' + (w.id === storage.activeWorldId ? ' selected' : '');

    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = w.name;
    const meta = document.createElement('div');
    meta.className = 'world-meta';
    const dateStr = new Date(w.updatedAt || w.createdAt).toLocaleDateString();
    meta.textContent = `Seed: ${w.seed} • Edits: ${w.edits?.length || 0} • ${dateStr}`;
    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'world-actions';

    const playBtn = document.createElement('button');
    playBtn.className = 'mc-btn mc-btn-primary mc-btn-small';
    playBtn.textContent = 'Play';
    playBtn.addEventListener('click', () => {
      storage.setActiveWorld(w.id);
      loadWorldIntoScene(w.seed, w.edits);
      player.spawnAt(8, 8);
      saveStatus.textContent = `Active World: "${w.name}" (Seed: ${w.seed})`;
      startOrResumeGame();
    });
    actions.appendChild(playBtn);

    const exportBtn = document.createElement('button');
    exportBtn.className = 'mc-btn mc-btn-small';
    exportBtn.textContent = 'Export';
    exportBtn.addEventListener('click', () => {
      if (w.id === storage.activeWorldId) {
        saveWorld();
      }
      const data = storage.exportWorldData(w.id);
      if (!data) return;
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (w.name || 'world').replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
      a.href = url;
      a.download = `${safeName}.voxelcraft.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
    actions.appendChild(exportBtn);

    const delBtn = document.createElement('button');
    delBtn.className = 'mc-btn mc-btn-danger mc-btn-small';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      storage.deleteWorld(w.id);
      const next = storage.getActiveWorld();
      loadWorldIntoScene(next.seed, next.edits);
      player.spawnAt(8, 8);
      saveStatus.textContent = `Active World: "${next.name}" (Seed: ${next.seed})`;
      renderWorldsList();
      scheduleCloudPush();
    });
    actions.appendChild(delBtn);

    item.appendChild(info);
    item.appendChild(actions);
    worldsListEl.appendChild(item);
  });
}

// Menu Event Listeners
btnMenuPlay.addEventListener('click', startOrResumeGame);
btnMenuWorlds.addEventListener('click', () => setGameState('worlds'));
btnMenuMp.addEventListener('click', () => {
  mpReturnState = 'menu';
  setGameState('mp');
});
btnMenuMode.addEventListener('click', () => cycleGameMode(false));

btnMenuControls.addEventListener('click', () => {
  controlsPanel.classList.toggle('hidden');
});

btnResume.addEventListener('click', startOrResumeGame);
btnPauseMode.addEventListener('click', () => cycleGameMode(false));
btnPauseMp.addEventListener('click', () => {
  mpReturnState = 'paused';
  setGameState('mp');
});

btnQuitTitle.addEventListener('click', () => {
  saveWorld();
  const token = ghAuth.getToken();
  if (token && mp.role !== 'client') {
    cloudSave.push(token, storage.exportCloudPayload()).catch(() => {});
  }
  setGameState('menu');
});

btnInvClose.addEventListener('click', startOrResumeGame);

btnRespawn.addEventListener('click', () => {
  player.spawnAt(8, 8);
  startOrResumeGame();
});

btnDeathTitle.addEventListener('click', () => {
  player.spawnAt(8, 8);
  setGameState('menu');
});

// Worlds Screen Listeners
btnCreateWorld.addEventListener('click', () => {
  const name = inputWorldName.value;
  const seedRaw = inputWorldSeed.value.trim();
  const seedNum = seedRaw ? Number(seedRaw) : undefined;
  const created = storage.createWorld(name, seedNum, []);
  inputWorldName.value = '';
  inputWorldSeed.value = '';
  loadWorldIntoScene(created.seed, created.edits);
  player.spawnAt(8, 8);
  saveStatus.textContent = `Active World: "${created.name}" (Seed: ${created.seed})`;
  renderWorldsList();
  scheduleCloudPush();
});

btnWorldsImport.addEventListener('click', () => {
  inputImportWorld.value = '';
  inputImportWorld.click();
});

inputImportWorld.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    let imported;
    try {
      imported = storage.importWorldData(parsed);
    } catch (err) {
      if (err.code === 'SEED_MISMATCH') {
        const strip = confirm(
          'Warning: This world file\'s seed was changed after export, so old block edits may float or cut into water/terrain.\n\nClick OK to import the new seed cleanly (without old edits), or Cancel to abort.'
        );
        if (!strip) return;
        imported = storage.importWorldData(parsed, { stripEdits: true });
      } else {
        throw err;
      }
    }
    loadWorldIntoScene(imported.seed, imported.edits, imported.id);
    player.spawnAt(8, 8);
    buildHotbar();
    saveStatus.textContent = `Imported "${imported.name}" (Seed: ${imported.seed})`;
    renderWorldsList();
    scheduleCloudPush();
  } catch (err) {
    saveStatus.textContent = `Import failed: ${err.message}`;
  }
});

btnWorldsSync.addEventListener('click', () => {
  syncWithGitHubCloud(true);
});

btnWorldsBack.addEventListener('click', () => setGameState('menu'));

// Multiplayer Screen Listeners
btnMpHost.addEventListener('click', () => {
  mp.hostGame(getLocalPlayerName(), () => ({
    seed: world.seed,
    edits: Array.from(world.edits.entries()),
  }));
});

btnMpCopy.addEventListener('click', () => {
  navigator.clipboard?.writeText(mpRoomCodeEl.textContent);
  mpStatusEl.textContent = `Copied ${mpRoomCodeEl.textContent} to clipboard!`;
});

btnMpJoin.addEventListener('click', () => {
  mp.joinGame(inputRoomCode.value, getLocalPlayerName());
});

btnMpDisconnect.addEventListener('click', () => {
  mp.disconnect();
  mpRoomDisplay.classList.add('hidden');
  btnMpDisconnect.classList.add('hidden');
  mpStatusEl.textContent = 'Disconnected.';
});

btnMpBack.addEventListener('click', () => setGameState(mpReturnState));

// GitHub Auth Listeners
btnMenuGh.addEventListener('click', () => {
  ghStatusEl.textContent = '';
  setGameState('gh');
});

btnGhOauthLogin.addEventListener('click', async () => {
  ghStatusEl.textContent = 'Redirecting to GitHub...';
  ghStatusEl.style.color = '#93c5fd';
  try {
    await ghAuth.startOAuthLogin();
  } catch (err) {
    ghStatusEl.textContent = err.message;
    ghStatusEl.style.color = '#fca5a5';
  }
});

btnGhLogout.addEventListener('click', () => {
  ghAuth.logout();
  cloudSave.clearCache();
  updateGitHubUI();
  saveStatus.textContent = `Active World: "${storage.getActiveWorld()?.name}" (Local)`;
});

btnGhBack.addEventListener('click', () => setGameState('menu'));

// Chat & Commands Input
function handleChatSubmit(raw) {
  const text = raw.trim();
  if (!text) return;

  if (text.startsWith('/')) {
    executeChatCommand(text, {
      player,
      world,
      systemMsg: (msg) => appendChatLine('System', msg),
      setGameMode: (mode) => {
        player.setGameMode(mode);
        localStorage.setItem(MODE_SAVE_KEY, mode);
        updateModeButtons();
        updateHudVisibility();
      },
      giveBlock: (blockId) => {
        inventory.addItem(blockId, 16);
        saveInventory();
        buildHotbar();
      },
      clearChat: () => {
        chatMessagesEl.innerHTML = '';
      },
    });
    return;
  }

  if (mp.isConnected) {
    mp.sendChat(text);
  } else {
    appendChatLine(getLocalPlayerName(), text);
  }
}

chatInput.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (e.code === 'Enter') {
    handleChatSubmit(chatInput.value);
    chatInput.value = '';
    startOrResumeGame();
  } else if (e.code === 'Escape') {
    chatInput.value = '';
    startOrResumeGame();
  }
});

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
  if (gameState === 'inventory') {
    heldItemEl.style.left = `${e.clientX}px`;
    heldItemEl.style.top = `${e.clientY}px`;
    return;
  }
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
    if (gameState === 'playing' && player.gameMode !== 'spectator') {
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

  if (e.code === 'KeyT' && gameState === 'playing') {
    e.preventDefault();
    chatInput.value = '';
    setGameState('chat');
    return;
  }

  if (e.code === 'Slash' && gameState === 'playing') {
    e.preventDefault();
    chatInput.value = '/';
    setGameState('chat');
    return;
  }

  if (e.code === 'KeyM' && gameState === 'playing') {
    e.preventDefault();
    cycleGameMode(true);
    return;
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
let isMining = false;
let miningProgress = 0;
let miningTargetKey = null;

function resetMining() {
  miningProgress = 0;
  miningTargetKey = null;
  miningBarEl.classList.add('hidden');
  miningFillEl.style.width = '0%';
  miningOverlayMesh.visible = false;
}

function saveWorld() {
  if (mp.role === 'client') return; // Clients don't overwrite host's local world
  const active = storage.getActiveWorld();
  if (active) {
    storage.saveWorldEdits(active.id, world.seed, Array.from(world.edits.entries()));
    scheduleCloudPush();
  }
}

function placeTargetedBlock() {
  if (!currentTarget || !player.canModifyBlocks()) return;
  const stack = inventory.slots[selectedSlot];
  if (!stack || !isPlaceableBlock(stack.id)) return;

  const [nx, ny, nz] = currentTarget.normal;
  const tx = currentTarget.x + nx;
  const ty = currentTarget.y + ny;
  const tz = currentTarget.z + nz;

  if (ty >= 0 && ty < CHUNK_HEIGHT && !player.intersectsBlock(tx, ty, tz)) {
    const placeId = stack.id;
    if (player.gameMode === 'creative' || inventory.consumeSlot(selectedSlot, 1)) {
      world.setBlock(tx, ty, tz, placeId);
      mp.sendBlockEdit(tx, ty, tz, placeId);
      saveWorld();
      if (player.gameMode !== 'creative') {
        saveInventory();
        buildHotbar();
      }
    }
  }
}

function breakTargetedBlockInstant() {
  if (!currentTarget || !player.canModifyBlocks()) return;
  // Creative mode can break any block, including Bedrock
  world.setBlock(currentTarget.x, currentTarget.y, currentTarget.z, BLOCK.AIR);
  mp.sendBlockEdit(currentTarget.x, currentTarget.y, currentTarget.z, BLOCK.AIR);
  saveWorld();
}

window.addEventListener('mousedown', (e) => {
  if (gameState !== 'playing' || !player.canModifyBlocks() || isTouchDevice) return;

  if (e.button === 0) {
    if (player.gameMode === 'creative') {
      breakTargetedBlockInstant();
    } else {
      isMining = true;
    }
  } else if (e.button === 2) {
    placeTargetedBlock();
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    isMining = false;
    resetMining();
  }
});

// Mobile Virtual Joystick & Touch Look
let joyTouchId = null;
let lookTouchId = null;
let lookLastX = 0;
let lookLastY = 0;

function updateJoystickFromTouch(touch) {
  const rect = touchJoystickEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width / 2 - 14;

  let dx = touch.clientX - cx;
  let dy = touch.clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }

  touchStickThumbEl.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  player.touchStrafe = dx / maxR;
  player.touchForward = -dy / maxR;
}

function resetJoystick() {
  joyTouchId = null;
  touchStickThumbEl.style.transform = 'translate(-50%, -50%)';
  player.touchStrafe = 0;
  player.touchForward = 0;
}

touchJoystickEl.addEventListener(
  'touchstart',
  (e) => {
    e.preventDefault();
    if (joyTouchId !== null) return;
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystickFromTouch(t);
  },
  { passive: false }
);

touchJoystickEl.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        updateJoystickFromTouch(t);
      }
    }
  },
  { passive: false }
);

touchJoystickEl.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) resetJoystick();
  }
});
touchJoystickEl.addEventListener('touchcancel', resetJoystick);

renderer.domElement.addEventListener(
  'touchstart',
  (e) => {
    if (gameState !== 'playing') return;
    if (lookTouchId === null) {
      const t = e.changedTouches[0];
      lookTouchId = t.identifier;
      lookLastX = t.clientX;
      lookLastY = t.clientY;
    }
  },
  { passive: true }
);

renderer.domElement.addEventListener(
  'touchmove',
  (e) => {
    if (gameState !== 'playing') return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lookLastX;
        const dy = t.clientY - lookLastY;
        lookLastX = t.clientX;
        lookLastY = t.clientY;
        player.onMouseMove(dx, dy, 0.0048);
      }
    }
  },
  { passive: false }
);

renderer.domElement.addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouchId) lookTouchId = null;
  }
});

// Mobile Action Buttons
btnTouchBreak.addEventListener('touchstart', (e) => {
  e.preventDefault();
  btnTouchBreak.classList.add('pressed');
  if (player.gameMode === 'creative') {
    breakTargetedBlockInstant();
  } else {
    isMining = true;
  }
});
btnTouchBreak.addEventListener('touchend', () => {
  btnTouchBreak.classList.remove('pressed');
  isMining = false;
  resetMining();
});

btnTouchPlace.addEventListener('touchstart', (e) => {
  e.preventDefault();
  btnTouchPlace.classList.add('pressed');
  placeTargetedBlock();
});
btnTouchPlace.addEventListener('touchend', () => btnTouchPlace.classList.remove('pressed'));

btnTouchJump.addEventListener('touchstart', (e) => {
  e.preventDefault();
  btnTouchJump.classList.add('pressed');
  player.touchJump = true;
});
btnTouchJump.addEventListener('touchend', () => {
  btnTouchJump.classList.remove('pressed');
  player.touchJump = false;
});

btnTouchDescend.addEventListener('touchstart', (e) => {
  e.preventDefault();
  btnTouchDescend.classList.add('pressed');
  player.touchDescend = true;
});
btnTouchDescend.addEventListener('touchend', () => {
  btnTouchDescend.classList.remove('pressed');
  player.touchDescend = false;
});

btnTouchSprint.addEventListener('click', () => {
  player.touchSprint = !player.touchSprint;
  btnTouchSprint.classList.toggle('active', player.touchSprint);
});

btnTouchFly.addEventListener('click', () => {
  if (player.gameMode === 'creative') {
    player.flying = !player.flying;
    player.velocity.y = 0;
    btnTouchFly.classList.toggle('active', player.flying);
  }
});

btnTouchPause.addEventListener('click', () => setGameState('paused'));
btnTouchInv.addEventListener('click', () => {
  if (player.gameMode !== 'spectator') setGameState('inventory');
});
btnTouchMode.addEventListener('click', () => cycleGameMode(true));
btnTouchChat.addEventListener('click', () => {
  chatInput.value = '';
  setGameState('chat');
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
    const badges = [formatModeName(player.gameMode).toUpperCase()];
    if (player.flying) badges.push('FLYING');
    if (player.inWater && player.gameMode !== 'spectator') badges.push('SWIMMING');
    if (player.sprinting) badges.push('SPRINTING');
    stateBadge.textContent = badges.join(' • ');
    stateBadge.classList.remove('hidden');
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

  if (gameState === 'menu' || gameState === 'worlds' || gameState === 'mp' || gameState === 'gh') {
    // 3D Panorama camera slowly orbiting over the voxel world
    panoramaYaw += dt * 0.1;
    const surface = world.getSurfaceHeight(8, 8);
    camera.position.set(8.5, Math.max(38, surface + 14) + Math.sin(panoramaYaw * 1.5) * 1.2, 8.5);
    camera.rotation.y = panoramaYaw;
    camera.rotation.x = -0.26;
    world.updateAround(8.5, 8.5);
  } else if (gameState === 'playing') {
    player.update(dt);
    if (mp.role !== 'client') {
      const flowed = world.updateWater(dt, (x, y, z, blockId) => {
        mp.sendBlockEdit(x, y, z, blockId);
      });
      if (flowed) saveWorld();
    }
    world.updateAround(player.position.x, player.position.z);
    mp.sendPlayerState(player);
    if (player.dead) {
      setGameState('dead');
    } else {
      renderStatusBars();
    }
  }

  mp.updateAvatars(dt);

  updateEnvironmentAndFov(dt);

  // Raycast for targeted block (only highlight in Survival where blocks can be modified)
  if (gameState === 'playing' && player.canModifyBlocks()) {
    camera.getWorldDirection(rayDir);
    currentTarget = raycastVoxel(world, camera.position, rayDir, 6);
    if (currentTarget) {
      highlightMesh.visible = true;
      highlightMesh.position.set(
        currentTarget.x + 0.5,
        currentTarget.y + 0.5,
        currentTarget.z + 0.5
      );

      // Progressive mining while holding left click
      const blockInfo = BLOCK_DATA[currentTarget.blockId];
      if (isMining && blockInfo && !blockInfo.unbreakable) {
        const key = `${currentTarget.x},${currentTarget.y},${currentTarget.z}`;
        if (key !== miningTargetKey) {
          miningTargetKey = key;
          miningProgress = 0;
        }
        const hardness = blockInfo.hardness ?? 1.0;
        miningProgress += Math.min(dt, 0.05) / hardness;

        if (miningProgress >= 1) {
          const dropId = getBlockDrop(currentTarget.blockId);
          world.setBlock(currentTarget.x, currentTarget.y, currentTarget.z, BLOCK.AIR);
          mp.sendBlockEdit(currentTarget.x, currentTarget.y, currentTarget.z, BLOCK.AIR);
          inventory.addItem(dropId, 1);
          saveWorld();
          saveInventory();
          buildHotbar();
          resetMining();
        } else {
          miningBarEl.classList.remove('hidden');
          miningFillEl.style.width = `${Math.round(miningProgress * 100)}%`;
          miningOverlayMesh.visible = true;
          miningOverlayMesh.position.set(
            currentTarget.x + 0.5,
            currentTarget.y + 0.5,
            currentTarget.z + 0.5
          );
          miningOverlayMat.opacity = miningProgress * 0.65;
        }
      } else {
        resetMining();
      }
    } else {
      highlightMesh.visible = false;
      resetMining();
    }
  } else {
    highlightMesh.visible = false;
    currentTarget = null;
    resetMining();
  }

  // Update Debug HUD if visible
  if (!debugHud.classList.contains('hidden')) {
    updateDebugHud();
  }

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
