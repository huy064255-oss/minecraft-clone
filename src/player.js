import * as THREE from 'three';
import { isFluid, isSolid } from './blocks.js';

const PLAYER_WIDTH = 0.6;
const PLAYER_HALF = PLAYER_WIDTH / 2;
const PLAYER_HEIGHT = 1.8;
const EYE_HEIGHT = 1.62;

const WALK_SPEED = 4.8;
const SPRINT_SPEED = 7.2;
const FLY_SPEED = 11.5;
const GRAVITY = 26.0;
const JUMP_SPEED = 8.7;

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;

    this.position = new THREE.Vector3(8, 40, 8);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.pitch = 0;

    this.onGround = false;
    this.flying = false;
    this.inWater = false;

    this.keys = new Set();
    this.camera.rotation.order = 'YXZ';
  }

  spawnAt(x, z) {
    const surface = this.world.getSurfaceHeight(Math.floor(x), Math.floor(z));
    this.position.set(x + 0.5, surface + 2, z + 0.5);
    this.velocity.set(0, 0, 0);
    this.onGround = false;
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

  onMouseMove(dx, dy, sensitivity = 0.0022) {
    this.yaw -= dx * sensitivity;
    this.pitch -= dy * sensitivity;
    const maxPitch = Math.PI / 2 - 0.01;
    this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));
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
    const clampedDt = Math.min(dt, 0.05);

    // Check water at feet/waist
    const waistBlock = this.world.getBlock(
      Math.floor(this.position.x),
      Math.floor(this.position.y + 0.6),
      Math.floor(this.position.z)
    );
    this.inWater = isFluid(waistBlock);

    // Horizontal movement input
    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW')) forward += 1;
    if (this.keys.has('KeyS')) forward -= 1;
    if (this.keys.has('KeyA')) strafe -= 1;
    if (this.keys.has('KeyD')) strafe += 1;

    const len = Math.hypot(forward, strafe);
    if (len > 0) {
      forward /= len;
      strafe /= len;
    }

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const moveX = -sin * forward + cos * strafe;
    const moveZ = -cos * forward - sin * strafe;

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = this.flying
      ? FLY_SPEED
      : this.inWater
      ? WALK_SPEED * 0.6
      : sprint
      ? SPRINT_SPEED
      : WALK_SPEED;

    this.velocity.x = moveX * speed;
    this.velocity.z = moveZ * speed;

    if (this.flying) {
      let vy = 0;
      if (this.keys.has('Space')) vy += FLY_SPEED * 0.85;
      if (sprint) vy -= FLY_SPEED * 0.85;
      this.velocity.y = vy;
    } else if (this.inWater) {
      this.velocity.y -= GRAVITY * 0.28 * clampedDt;
      if (this.keys.has('Space')) {
        this.velocity.y = 4.2;
      }
      this.velocity.y = Math.max(-4.0, Math.min(4.8, this.velocity.y));
    } else {
      this.velocity.y -= GRAVITY * clampedDt;
      if (this.keys.has('Space') && this.onGround) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }
    }

    // Move & resolve collisions per axis
    this.moveAxis('x', this.velocity.x * clampedDt);
    this.moveAxis('z', this.velocity.z * clampedDt);
    this.moveAxis('y', this.velocity.y * clampedDt);

    // Prevent falling below world
    if (this.position.y < -10) {
      this.spawnAt(this.position.x, this.position.z);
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
        }
        this.velocity.y = 0;
      }
    } else if (axis === 'y') {
      this.onGround = false;
    }
  }
}
