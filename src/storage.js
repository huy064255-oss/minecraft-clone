// Multi-world save manager backed by localStorage

const WORLDS_KEY = 'voxelcraft_worlds_v1';
const ACTIVE_WORLD_KEY = 'voxelcraft_active_world_v1';
const LEGACY_SAVE_KEY = 'voxelcraft_save_v1';

export class WorldStorage {
  constructor() {
    this.worlds = [];
    this.activeWorldId = null;
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(WORLDS_KEY);
      this.worlds = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(this.worlds)) this.worlds = [];
    } catch {
      this.worlds = [];
    }

    // Migrate legacy single-world save if present and no worlds exist yet
    if (this.worlds.length === 0) {
      const legacyRaw = localStorage.getItem(LEGACY_SAVE_KEY);
      if (legacyRaw) {
        try {
          const parsed = JSON.parse(legacyRaw);
          const migrated = this.createWorld(
            'My World',
            typeof parsed.seed === 'number' ? parsed.seed : 42197,
            Array.isArray(parsed.edits) ? parsed.edits : []
          );
          this.activeWorldId = migrated.id;
          return;
        } catch {
          // Ignore corrupt legacy save
        }
      }
      const initial = this.createWorld('Starter World', 42197, []);
      this.activeWorldId = initial.id;
      return;
    }

    const savedActive = localStorage.getItem(ACTIVE_WORLD_KEY);
    if (savedActive && this.worlds.some((w) => w.id === savedActive)) {
      this.activeWorldId = savedActive;
    } else {
      this.activeWorldId = this.worlds[0].id;
    }
    this.persist();
  }

  persist() {
    localStorage.setItem(WORLDS_KEY, JSON.stringify(this.worlds));
    if (this.activeWorldId) {
      localStorage.setItem(ACTIVE_WORLD_KEY, this.activeWorldId);
    }
  }

  getActiveWorld() {
    return this.worlds.find((w) => w.id === this.activeWorldId) || this.worlds[0];
  }

  setActiveWorld(id) {
    if (this.worlds.some((w) => w.id === id)) {
      this.activeWorldId = id;
      this.persist();
      return this.getActiveWorld();
    }
    return null;
  }

  createWorld(name, seedInput, initialEdits = []) {
    const cleanName = (name || '').trim() || `World ${this.worlds.length + 1}`;
    const seed =
      typeof seedInput === 'number' && Number.isFinite(seedInput)
        ? Math.floor(Math.abs(seedInput))
        : Math.floor(Math.random() * 900000) + 100000;

    const now = Date.now();
    const world = {
      id: `w_${now}_${Math.random().toString(36).slice(2, 7)}`,
      name: cleanName,
      seed,
      edits: initialEdits,
      createdAt: now,
      updatedAt: now,
    };
    this.worlds.unshift(world);
    this.activeWorldId = world.id;
    this.persist();
    return world;
  }

  saveWorldEdits(id, seed, editsArray) {
    const target = this.worlds.find((w) => w.id === id);
    if (!target) return;
    target.seed = seed;
    target.edits = editsArray;
    target.updatedAt = Date.now();
    this.persist();
  }

  deleteWorld(id) {
    this.worlds = this.worlds.filter((w) => w.id !== id);
    if (this.worlds.length === 0) {
      this.createWorld('New World', undefined, []);
    } else if (this.activeWorldId === id) {
      this.activeWorldId = this.worlds[0].id;
    }
    this.persist();
  }
}
