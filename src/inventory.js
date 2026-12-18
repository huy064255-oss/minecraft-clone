import { BLOCK, BLOCK_DATA, ITEM } from './blocks.js';

export const MAX_STACK = 64;
export const HOTBAR_SIZE = 9;
export const MAIN_INV_SIZE = 27;
export const TOTAL_SLOTS = HOTBAR_SIZE + MAIN_INV_SIZE;
export const ARMOR_SLOTS = ['helmet', 'chestplate', 'leggings', 'boots'];

const INV_KEY_PREFIX = 'voxelcraft_inv_v2_';

function cloneStack(s) {
  return s ? { id: s.id, count: s.count } : null;
}

export class SurvivalInventory {
  constructor() {
    // 0..8 = hotbar, 9..35 = main inventory
    this.slots = new Array(TOTAL_SLOTS).fill(null);
    this.armor = {
      helmet: null,
      chestplate: null,
      leggings: null,
      boots: null,
    };
    this.craftGrid = [null, null, null, null]; // 2x2: [tl, tr, bl, br]
    this.held = null; // Cursor item when dragging/moving in inventory
  }

  loadForWorld(worldId) {
    this.slots = new Array(TOTAL_SLOTS).fill(null);
    this.armor = { helmet: null, chestplate: null, leggings: null, boots: null };
    this.craftGrid = [null, null, null, null];
    this.held = null;

    try {
      const raw = localStorage.getItem(INV_KEY_PREFIX + worldId);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.slots) && parsed.slots.length === TOTAL_SLOTS) {
          this.slots = parsed.slots.map(cloneStack);
        }
        if (parsed.armor) {
          for (const key of ARMOR_SLOTS) {
            this.armor[key] = cloneStack(parsed.armor[key]);
          }
        }
      }
    } catch {
      // Fresh inventory
    }
  }

  saveForWorld(worldId) {
    if (!worldId) return;
    localStorage.setItem(
      INV_KEY_PREFIX + worldId,
      JSON.stringify({
        slots: this.slots,
        armor: this.armor,
      })
    );
  }

  getTotalDefense() {
    let def = 0;
    for (const key of ARMOR_SLOTS) {
      const item = this.armor[key];
      if (item) {
        def += BLOCK_DATA[item.id]?.defense || 0;
      }
    }
    return def; // max 11 (2+4+3+2)
  }

  addItem(id, count = 1) {
    if (!id || count <= 0) return 0;
    let remaining = count;
    const isArmor = Boolean(BLOCK_DATA[id]?.armorSlot);
    const maxStack = isArmor ? 1 : MAX_STACK;

    // 1. Fill existing stacks
    if (maxStack > 1) {
      for (let i = 0; i < TOTAL_SLOTS && remaining > 0; i++) {
        const s = this.slots[i];
        if (s && s.id === id && s.count < maxStack) {
          const add = Math.min(remaining, maxStack - s.count);
          s.count += add;
          remaining -= add;
        }
      }
    }

    // 2. Fill empty slots (hotbar first, then main)
    for (let i = 0; i < TOTAL_SLOTS && remaining > 0; i++) {
      if (!this.slots[i]) {
        const add = Math.min(remaining, maxStack);
        this.slots[i] = { id, count: add };
        remaining -= add;
      }
    }

    return count - remaining;
  }

  consumeSlot(index, count = 1) {
    const s = this.slots[index];
    if (!s || s.count < count) return false;
    s.count -= count;
    if (s.count <= 0) {
      this.slots[index] = null;
    }
    return true;
  }

  getCraftingResult() {
    const ids = this.craftGrid.map((s) => (s ? s.id : 0));
    const nonZero = ids.filter((id) => id !== 0);
    if (nonZero.length === 0) return null;

    // 1 Oak Log (anywhere) -> 4 Oak Planks
    if (nonZero.length === 1 && nonZero[0] === BLOCK.OAK_LOG) {
      return { id: BLOCK.WOOD_PLANK, count: 4 };
    }

    // 2x2 Sand -> 4 Glass
    if (ids.every((id) => id === BLOCK.SAND)) {
      return { id: BLOCK.GLASS, count: 4 };
    }

    // 2x2 Oak Planks -> 4 Bricks
    if (ids.every((id) => id === BLOCK.WOOD_PLANK)) {
      return { id: BLOCK.BRICK, count: 4 };
    }

    // 2x2 Dirt -> 2 Grass Block
    if (ids.every((id) => id === BLOCK.DIRT)) {
      return { id: BLOCK.GRASS, count: 2 };
    }

    // Stone Armor (from Cobblestone)
    const [tl, tr, bl, br] = ids;
    if (tl === BLOCK.COBBLESTONE && tr === BLOCK.COBBLESTONE && bl === 0 && br === 0) {
      return { id: ITEM.HELMET_STONE, count: 1 };
    }
    if (tl === BLOCK.COBBLESTONE && tr === BLOCK.COBBLESTONE && bl === BLOCK.COBBLESTONE && br === BLOCK.COBBLESTONE) {
      return { id: ITEM.CHEST_STONE, count: 1 };
    }
    if (tl === BLOCK.COBBLESTONE && tr === 0 && bl === BLOCK.COBBLESTONE && br === 0) {
      return { id: ITEM.LEGS_STONE, count: 1 };
    }
    if (tl === 0 && tr === 0 && bl === BLOCK.COBBLESTONE && br === BLOCK.COBBLESTONE) {
      return { id: ITEM.BOOTS_STONE, count: 1 };
    }

    return null;
  }

  craftOnce() {
    const result = this.getCraftingResult();
    if (!result) return false;

    const maxStack = BLOCK_DATA[result.id]?.armorSlot ? 1 : MAX_STACK;
    if (this.held) {
      if (this.held.id !== result.id || this.held.count + result.count > maxStack) {
        return false;
      }
      this.held.count += result.count;
    } else {
      this.held = { id: result.id, count: result.count };
    }

    // Consume 1 from each non-empty crafting slot
    for (let i = 0; i < 4; i++) {
      if (this.craftGrid[i]) {
        this.craftGrid[i].count -= 1;
        if (this.craftGrid[i].count <= 0) {
          this.craftGrid[i] = null;
        }
      }
    }
    return true;
  }

  returnCraftGridToInventory() {
    for (let i = 0; i < 4; i++) {
      const s = this.craftGrid[i];
      if (s) {
        this.addItem(s.id, s.count);
        this.craftGrid[i] = null;
      }
    }
    if (this.held) {
      this.addItem(this.held.id, this.held.count);
      this.held = null;
    }
  }
}
