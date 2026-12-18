import * as THREE from 'three';

const ROOM_PREFIX = 'voxelcraft-room-';

function makeNameTagSprite(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(16, 14, 224, 36);
  ctx.font = 'bold 24px Courier New, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 128, 32);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 2.25, 0);
  return sprite;
}

function createAvatarMesh(name, colorHex = 0x3b82f6) {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
  const shirtMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
  head.position.set(0, 1.56, 0);
  group.add(head);

  // Body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.28), shirtMat);
  body.position.set(0, 0.96, 0);
  group.add(body);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.36, 0.96, 0);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0.36, 0.96, 0);
  group.add(rightArm);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.22, 0.6, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.3, 0);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.13, 0.3, 0);
  group.add(rightLeg);

  const tag = makeNameTagSprite(name);
  group.add(tag);

  group.userData = { head, leftArm, rightArm, leftLeg, rightLeg, walkPhase: 0 };
  return group;
}

export class MultiplayerManager {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.peer = null;
    this.role = null; // 'host' | 'client' | null
    this.roomCode = null;
    this.playerName = 'Player';
    this.connections = new Map(); // peerId -> DataConnection
    this.remotePlayers = new Map(); // peerId -> { name, mesh, targetPos, targetYaw, targetPitch, mode }
    this.lastSendTime = 0;
  }

  get isConnected() {
    return this.role !== null && this.peer !== null && !this.peer.destroyed;
  }

  get playerCount() {
    return 1 + this.remotePlayers.size;
  }

  generateRoomCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  hostGame(playerName, getWorldPayload) {
    this.disconnect();
    if (typeof window.Peer !== 'function') {
      this.callbacks.onStatus?.('PeerJS failed to load. Check internet connection.', true);
      return;
    }

    this.playerName = (playerName || 'Host').trim().slice(0, 16) || 'Host';
    const code = this.generateRoomCode();
    const peerId = ROOM_PREFIX + code;

    this.callbacks.onStatus?.(`Starting room VC-${code}...`);
    this.peer = new window.Peer(peerId);
    this.role = 'host';
    this.roomCode = code;

    this.peer.on('open', () => {
      this.callbacks.onStatus?.(`Room VC-${code} live! Share this code with friends.`);
      this.callbacks.onRoomReady?.(code);
    });

    this.peer.on('connection', (conn) => {
      this.setupHostConnection(conn, getWorldPayload);
    });

    this.peer.on('error', (err) => {
      this.callbacks.onStatus?.(`Host error: ${err.type || err.message}`, true);
    });
  }

  setupHostConnection(conn, getWorldPayload) {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      // Send full world state to the newly joined player
      const payload = getWorldPayload();
      conn.send({
        type: 'world_init',
        seed: payload.seed,
        edits: payload.edits,
        hostId: this.peer.id,
        hostName: this.playerName,
      });
      this.callbacks.onChat?.('System', `A player joined (${this.connections.size} connected).`);
      this.callbacks.onPeerCountChange?.();
    });

    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'player_state') {
        this.updateRemotePlayer(conn.peer, msg);
        this.broadcast(msg, conn.peer);
      } else if (msg.type === 'block_set') {
        this.callbacks.onRemoteBlock?.(msg.x, msg.y, msg.z, msg.blockId);
        this.broadcast(msg, conn.peer);
      } else if (msg.type === 'chat') {
        this.callbacks.onChat?.(msg.name || 'Player', msg.text);
        this.broadcast(msg, conn.peer);
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      this.removeRemotePlayer(conn.peer);
      this.broadcast({ type: 'peer_leave', id: conn.peer });
      this.callbacks.onChat?.('System', 'A player left the game.');
      this.callbacks.onPeerCountChange?.();
    });
  }

  joinGame(rawCode, playerName) {
    this.disconnect();
    if (typeof window.Peer !== 'function') {
      this.callbacks.onStatus?.('PeerJS failed to load. Check internet connection.', true);
      return;
    }

    const code = rawCode.replace(/^VC-/i, '').trim();
    if (!code) {
      this.callbacks.onStatus?.('Enter a valid room code (e.g. VC-1234).', true);
      return;
    }

    this.playerName = (playerName || 'Guest').trim().slice(0, 16) || 'Guest';
    this.role = 'client';
    this.roomCode = code;
    this.callbacks.onStatus?.(`Connecting to VC-${code}...`);

    this.peer = new window.Peer();
    this.peer.on('open', () => {
      const conn = this.peer.connect(ROOM_PREFIX + code, { reliable: true });
      this.connections.set(conn.peer, conn);

      conn.on('open', () => {
        this.callbacks.onStatus?.(`Connected to VC-${code}! Syncing world...`);
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'world_init') {
          this.callbacks.onWorldInit?.(msg.seed, msg.edits);
          this.callbacks.onStatus?.(`Joined VC-${code}!`);
          this.callbacks.onJoined?.(code);
        } else if (msg.type === 'player_state') {
          if (msg.id && msg.id !== this.peer.id) {
            this.updateRemotePlayer(msg.id, msg);
          }
        } else if (msg.type === 'block_set') {
          this.callbacks.onRemoteBlock?.(msg.x, msg.y, msg.z, msg.blockId);
        } else if (msg.type === 'chat') {
          this.callbacks.onChat?.(msg.name || 'Player', msg.text);
        } else if (msg.type === 'peer_leave') {
          this.removeRemotePlayer(msg.id);
        }
      });

      conn.on('close', () => {
        this.callbacks.onChat?.('System', 'Disconnected from host.');
        this.disconnect();
      });

      conn.on('error', (err) => {
        this.callbacks.onStatus?.(`Connection error: ${err.message || err.type}`, true);
      });
    });

    this.peer.on('error', (err) => {
      this.callbacks.onStatus?.(`Could not join VC-${code}: ${err.type || err.message}`, true);
    });
  }

  broadcast(msg, excludePeerId = null) {
    for (const [id, conn] of this.connections.entries()) {
      if (id === excludePeerId) continue;
      if (conn.open) {
        conn.send(msg);
      }
    }
  }

  sendBlockEdit(x, y, z, blockId) {
    if (!this.isConnected) return;
    this.broadcast({ type: 'block_set', x, y, z, blockId });
  }

  sendChat(text) {
    if (!this.isConnected || !text.trim()) return;
    const msg = { type: 'chat', name: this.playerName, text: text.trim().slice(0, 140) };
    this.broadcast(msg);
    this.callbacks.onChat?.(this.playerName, msg.text);
  }

  sendPlayerState(player) {
    if (!this.isConnected || !this.peer?.id) return;
    const now = performance.now();
    if (now - this.lastSendTime < 50) return; // ~20 Hz
    this.lastSendTime = now;

    this.broadcast({
      type: 'player_state',
      id: this.peer.id,
      name: this.playerName,
      x: player.position.x,
      y: player.position.y,
      z: player.position.z,
      yaw: player.yaw,
      pitch: player.pitch,
      mode: player.gameMode,
    });
  }

  updateRemotePlayer(id, data) {
    let remote = this.remotePlayers.get(id);
    if (!remote) {
      const colors = [0x3b82f6, 0x10b981, 0xf59e0b, 0xec4899, 0x8b5cf6];
      const color = colors[this.remotePlayers.size % colors.length];
      const mesh = createAvatarMesh(data.name || 'Player', color);
      mesh.position.set(data.x, data.y, data.z);
      this.scene.add(mesh);
      remote = {
        id,
        name: data.name || 'Player',
        mesh,
        targetPos: new THREE.Vector3(data.x, data.y, data.z),
        targetYaw: data.yaw || 0,
        targetPitch: data.pitch || 0,
        mode: data.mode || 'survival',
      };
      this.remotePlayers.set(id, remote);
      this.callbacks.onPeerCountChange?.();
    } else {
      remote.targetPos.set(data.x, data.y, data.z);
      remote.targetYaw = data.yaw || 0;
      remote.targetPitch = data.pitch || 0;
      remote.mode = data.mode || 'survival';
    }
    remote.mesh.visible = remote.mode !== 'spectator';
  }

  removeRemotePlayer(id) {
    const remote = this.remotePlayers.get(id);
    if (!remote) return;
    this.scene.remove(remote.mesh);
    this.remotePlayers.delete(id);
    this.callbacks.onPeerCountChange?.();
  }

  updateAvatars(dt) {
    const alpha = Math.min(1, dt * 12);
    for (const remote of this.remotePlayers.values()) {
      const prevPos = remote.mesh.position.clone();
      remote.mesh.position.lerp(remote.targetPos, alpha);
      remote.mesh.rotation.y = remote.targetYaw;
      remote.mesh.userData.head.rotation.x = remote.targetPitch * 0.6;

      const moved = remote.mesh.position.distanceTo(prevPos);
      if (moved > 0.005) {
        remote.mesh.userData.walkPhase += dt * 10;
        const swing = Math.sin(remote.mesh.userData.walkPhase) * 0.55;
        remote.mesh.userData.leftArm.rotation.x = swing;
        remote.mesh.userData.rightArm.rotation.x = -swing;
        remote.mesh.userData.leftLeg.rotation.x = -swing;
        remote.mesh.userData.rightLeg.rotation.x = swing;
      }
    }
  }

  disconnect() {
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {}
    }
    this.connections.clear();

    for (const remote of this.remotePlayers.values()) {
      this.scene.remove(remote.mesh);
    }
    this.remotePlayers.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {}
      this.peer = null;
    }

    this.role = null;
    this.roomCode = null;
    this.callbacks.onPeerCountChange?.();
  }
}
