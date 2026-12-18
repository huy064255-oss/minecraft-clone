import * as THREE from 'three';
import { isFluid, isSolid } from './blocks.js';

export const GAME_MODES = ['survival', 'creative', 'adventure', 'spectator'];

const PLAYER_WIDTH = 0.6;
const PLAYER_HALF = PLAYER_WIDTH / 2;
const PLAYER_HEIGHT = 1.8;
const EYE_HEIGHT = 1.62;

const WALK_SPEED = 4.8;
const SPRINT_SPEED = 7.6;
const FLY_SPEED = 11.5;
const FLY_FAST_SPEED = 18.0;
const SWIM_SPEED = 3.4;
const SWIM_SPRINT_SPEED = 5.6;

const GRAVITY = 26.0;
const JUMP_SPEED = 8.7;

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;

    this.gameMode = 'survival';
    this.position = new THREE.Vector3(8, 40, 8);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;

    this.onGround = false;
    this.flying = false;
    this.sprinting = false;
    this.inWater = false;
    this.headInWater = false;

    this.maxHealth = 20;
    this.health = 20;
    this.maxOxygen = 10;
    this.oxygen = 10;
    this.fallStartY = null;
    this.drownTimer = 0;
    this.dead = false;
    this.deathReason = '';

    this.keys = new Set();
    this.touchForward = 0;
    this.touchStrafe = 0;
    this.touchJump = false;
    this.touchDescend = false;
    this.touchSprint = false;
    this.lastSpaceTime = 0;
    this.lastWTime = 0;
    this.sprintToggled = false;

    this.camera.rotation.order = 'YXZ';
  }

  setGameMode(mode) {
    if (!GAME_MODES.includes(mode)) return;
    this.gameMode = mode;

    if (mode === 'spectator') {
      this.flying = true;
      this.velocity.set(0, 0, 0);
      this.fallStartY = null;
      this.oxygen = this.maxOxygen;
    } else if (mode === 'creative') {
      this.fallStartY = null;
      this.oxygen = this.maxOxygen;
      this.health = this.maxHealth;
    } else {
      this.flying = false;
      this.fallStartY = this.position.y;
    }
  }

  canModifyBlocks() {
    return this.gameMode === 'survival' || this.gameMode === 'creative';
  }

  spawnAt(x, z) {
    const surface = this.world.getSurfaceHeight(Math.floor(x), Math.floor(z));
    this.position.set(x + 0.5, surface + 2, z + 0.5);
    this.velocity.set(0, 0, 0);
    this.onGround = false;
    this.flying = this.gameMode === 'spectator';
    this.sprinting = false;
    this.health = this.maxHealth;
    this.oxygen = this.maxOxygen;
    this.fallStartY = null;
    this.drownTimer = 0;
    this.dead = false;
    this.deathReason = '';
    this.syncCamera();
  }

  syncCamera() {
    this.camera.position.set(
      this.position.x,
      this.position.y + EYE_HEIGHT,
      this.position.z
    );
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  onKeyDown(code) {
    const now = performance.now();

    // Double-tap Space to toggle flying in Creative mode
    if (this.gameMode === 'creative' && code === 'Space' && !this.keys.has('Space')) {
      if (now - this.lastSpaceTime < 280) {
        this.flying = !this.flying;
        this.velocity.y = 0;
        this.lastSpaceTime = 0;
      } else {
        this.lastSpaceTime = now;
      }
    }

    if (this.gameMode === 'creative' && code === 'KeyF' && !this.keys.has('KeyF')) {
      this.flying = !this.flying;
      this.velocity.y = 0;
    }

    // Double-tap W to sprint
    if (code === 'KeyW' && !this.keys.has('KeyW')) {
      if (now - this.lastWTime < 280) {
        this.sprintToggled = true;
      }
      this.lastWTime = now;
    }

    this.keys.add(code);
  }

  onKeyUp(code) {
    this.keys.delete(code);
    if (code === 'KeyW') {
      this.sprintToggled = false;
    }
  }

  clearKeys() {
    this.keys.clear();
    this.touchForward = 0;
    this.touchStrafe = 0;
    this.touchJump = false;
    this.touchDescend = false;
    this.sprintToggled = false;
    this.sprinting = false;
  }

  onMouseMove(dx, dy, sensitivity = 0.0022) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const maxPitch = Math.PI / 2 - 0.01;
    this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));
  }

  takeDamage(amount, reason) {
    if (this.gameMode === 'spectator' || this.gameMode === 'creative' || this.dead || amount <= 0) {
      return;
    }
    const defense = this.getDefense ? this.getDefense() : 0;
    // Each defense point reduces incoming damage by ~6% (max ~66%)
    const mitigated = Math.max(1, Math.round(amount * (1 - Math.min(0.66, defense * 0.06))));
    this.health = Math.max(0, this.health - mitigated);
    if (this.health === 0) {
      this.dead = true;
      this.deathReason = reason;
      this.velocity.set(0, 0, 0);
    }
  }

  collidesAt(px, py, pz) {
    const minX = Math.floor(px - PLAYER_HALF);
    const maxX = Math.floor(px + PLAYER_HALF);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + PLAYER_HEIGHT - 0.001);
    const minZ = Math.floor(pz - PLAYER_HALF);
    const maxZ = Math.floor(pz + PLAYER_HALF);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (isSolid(this.world.getBlock(x, y, z))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  intersectsBlock(bx, by, bz) {
    const pMinX = this.position.x - PLAYER_HALF;
    const pMaxX = this.position.x + PLAYER_HALF;
    const pMinY = this.position.y;
    const pMaxY = this.position.y + PLAYER_HEIGHT;
    const pMinZ = this.position.z - PLAYER_HALF;
    const pMaxZ = this.position.z + PLAYER_HALF;

    return (
      pMaxX > bx &&
      pMinX < bx + 1 &&
      pMaxY > by &&
      pMinY < by + 1 &&
      pMaxZ > bz &&
      pMinZ < bz + 1
    );
  }

  update(dt) {
    if (this.dead) return;
    const clampedDt = Math.min(dt, 0.05);

    const bx = Math.floor(this.position.x);
    const bz = Math.floor(this.position.z);
    const feetBlock = this.world.getBlock(bx, Math.floor(this.position.y + 0.1), bz);
    const waistBlock = this.world.getBlock(bx, Math.floor(this.position.y + 0.7), bz);
    const eyeBlock = this.world.getBlock(bx, Math.floor(this.position.y + EYE_HEIGHT), bz);

    this.inWater = isFluid(feetBlock) || isFluid(waistBlock);
    this.headInWater = isFluid(eyeBlock);

    // Horizontal movement input (keyboard + touch joystick)
    let forward = this.touchForward;
    let strafe = this.touchStrafe;
    if (this.keys.has('KeyW')) forward += 1;
    if (this.keys.has('KeyS')) forward -= 1;
    if (this.keys.has('KeyA')) strafe -= 1;
    if (this.keys.has('KeyD')) strafe += 1;

    const len = Math.hypot(forward, strafe);
    if (len > 1) {
      forward /= len;
      strafe /= len;
    }

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const moveX = -sin * forward + cos * strafe;
    const moveZ = -cos * forward - sin * strafe;

    const shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchDescend;
    const ctrlHeld = this.keys.has('ControlLeft') || this.keys.has('ControlRight');
    const jumpHeld = this.keys.has('Space') || this.touchJump;

    const wantsSprint =
      forward > 0.2 &&
      (this.touchSprint || ctrlHeld || this.sprintToggled || (!this.flying && !this.inWater && shiftHeld));
    this.sprinting = wantsSprint;

    if (this.gameMode === 'spectator') {
      // Noclip flight
      this.flying = true;
      const targetSpeed = this.sprinting ? FLY_FAST_SPEED : FLY_SPEED;
      const smooth = Math.min(1, clampedDt * 12);

      this.velocity.x += (moveX * targetSpeed - this.velocity.x) * smooth;
      this.velocity.z += (moveZ * targetSpeed - this.velocity.z) * smooth;

      let targetVy = 0;
      if (jumpHeld) targetVy += FLY_SPEED * 0.9;
      if (shiftHeld) targetVy -= FLY_SPEED * 0.9;
      this.velocity.y += (targetVy - this.velocity.y) * smooth;

      this.position.x += this.velocity.x * clampedDt;
      this.position.y += this.velocity.y * clampedDt;
      this.position.z += this.velocity.z * clampedDt;
      this.syncCamera();
      return;
    }

    if (this.gameMode === 'creative' && this.flying) {
      const targetSpeed = this.sprinting ? FLY_FAST_SPEED : FLY_SPEED;
      const smooth = Math.min(1, clampedDt * 12);

      this.velocity.x += (moveX * targetSpeed - this.velocity.x) * smooth;
      this.velocity.z += (moveZ * targetSpeed - this.velocity.z) * smooth;

      let targetVy = 0;
      if (jumpHeld) targetVy += FLY_SPEED * 0.9;
      if (shiftHeld) targetVy -= FLY_SPEED * 0.9;
      this.velocity.y += (targetVy - this.velocity.y) * smooth;

      this.moveAxis('x', this.velocity.x * clampedDt);
      this.moveAxis('z', this.velocity.z * clampedDt);
      this.moveAxis('y', this.velocity.y * clampedDt);
      this.syncCamera();
      return;
    }

    if (this.gameMode !== 'creative') {
      this.flying = false;
    }

    if (this.inWater) {
      this.fallStartY = null;
      const targetSpeed = this.sprinting ? SWIM_SPRINT_SPEED : SWIM_SPEED;
      const smooth = Math.min(1, clampedDt * 8);
      this.velocity.x += (moveX * targetSpeed - this.velocity.x) * smooth;
      this.velocity.z += (moveZ * targetSpeed - this.velocity.z) * smooth;

      if (jumpHeld) {
        const aboveWaist = this.world.getBlock(bx, Math.floor(this.position.y + 1.2), bz);
        if (
          !isFluid(aboveWaist) &&
          this.collidesAt(this.position.x + moveX * 0.2, this.position.y, this.position.z + moveZ * 0.2)
        ) {
          this.velocity.y = 6.5;
        } else {
          this.velocity.y += (4.8 - this.velocity.y) * Math.min(1, clampedDt * 10);
        }
      } else if (shiftHeld) {
        this.velocity.y += (-5.2 - this.velocity.y) * Math.min(1, clampedDt * 10);
      } else {
        this.velocity.y -= GRAVITY * 0.18 * clampedDt;
        this.velocity.y *= Math.max(0, 1 - clampedDt * 3.5);
      }
      this.velocity.y = Math.max(-6.0, Math.min(7.0, this.velocity.y));
    } else {
      const speed = this.sprinting ? SPRINT_SPEED : WALK_SPEED;
      this.velocity.x = moveX * speed;
      this.velocity.z = moveZ * speed;

      this.velocity.y -= GRAVITY * clampedDt;
      if (jumpHeld && this.onGround) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }

      if (!this.onGround && this.velocity.y < 0) {
        if (this.fallStartY === null || this.position.y > this.fallStartY) {
          this.fallStartY = this.position.y;
        }
      }
    }

    // Move & resolve collisions per axis
    this.moveAxis('x', this.velocity.x * clampedDt);
    this.moveAxis('z', this.velocity.z * clampedDt);
    this.moveAxis('y', this.velocity.y * clampedDt);

    // Oxygen & drowning
    if (this.headInWater) {
      this.oxygen = Math.max(0, this.oxygen - clampedDt * 1.0);
      if (this.oxygen === 0) {
        this.drownTimer += clampedDt;
        if (this.drownTimer >= 1.0) {
          this.drownTimer -= 1.0;
          this.takeDamage(2, 'Drowned');
        }
      }
    } else {
      this.oxygen = Math.min(this.maxOxygen, this.oxygen + clampedDt * 4.0);
      this.drownTimer = 0;
    }

    // Void check
    if (this.position.y < -10) {
      this.takeDamage(this.maxHealth, 'Fell out of the world');
    }

    this.syncCamera();
  }

  moveAxis(axis, delta) {
    if (delta === 0) return;
    const prev = this.position[axis];
    this.position[axis] += delta;

    if (this.collidesAt(this.position.x, this.position.y, this.position.z)) {
      this.position[axis] = prev;
      if (axis === 'y') {
        if (delta < 0) {
          this.onGround = true;
          if (this.fallStartY !== null) {
            const fallDist = this.fallStartY - this.position.y;
            if (fallDist > 3.5) {
              const dmg = Math.floor(fallDist - 3);
              this.takeDamage(dmg, 'Fell from a high place');
            }
            this.fallStartY = null;
          }
        }
        this.velocity.y = 0;
      }
    } else if (axis === 'y') {
      this.onGround = false;
    }
  }
}
