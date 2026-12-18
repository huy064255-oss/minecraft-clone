// Block IDs and metadata
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  WOOD_PLANK: 5,
  OAK_LOG: 6,
  OAK_LEAVES: 7,
  SAND: 8,
  WATER: 9,
  GLASS: 10,
  BRICK: 11,
  BEDROCK: 12,
  COAL_ORE: 13,
};

// Virtual item IDs (>= 100) for armor & non-placeable items
export const ITEM = {
  HELMET_STONE: 101,
  CHEST_STONE: 102,
  LEGS_STONE: 103,
  BOOTS_STONE: 104,
};

// Texture tile indices in the 16x16-tile atlas (see textures.js)
export const TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  WOOD_PLANK: 5,
  OAK_LOG_SIDE: 6,
  OAK_LOG_TOP: 7,
  OAK_LEAVES: 8,
  SAND: 9,
  WATER: 10,
  GLASS: 11,
  BRICK: 12,
  BEDROCK: 13,
  COAL_ORE: 14,
};

export const BLOCK_DATA = {
  [BLOCK.AIR]: {
    name: 'Air',
    solid: false,
    transparent: true,
  },
  [BLOCK.GRASS]: {
    name: 'Grass Block',
    solid: true,
    transparent: false,
    hardness: 0.6,
    tiles: { top: TILE.GRASS_TOP, bottom: TILE.DIRT, side: TILE.GRASS_SIDE },
  },
  [BLOCK.DIRT]: {
    name: 'Dirt',
    solid: true,
    transparent: false,
    hardness: 0.5,
    tiles: { top: TILE.DIRT, bottom: TILE.DIRT, side: TILE.DIRT },
  },
  [BLOCK.STONE]: {
    name: 'Stone',
    solid: true,
    transparent: false,
    hardness: 2.0,
    tiles: { top: TILE.STONE, bottom: TILE.STONE, side: TILE.STONE },
  },
  [BLOCK.COBBLESTONE]: {
    name: 'Cobblestone',
    solid: true,
    transparent: false,
    hardness: 2.2,
    tiles: { top: TILE.COBBLESTONE, bottom: TILE.COBBLESTONE, side: TILE.COBBLESTONE },
  },
  [BLOCK.WOOD_PLANK]: {
    name: 'Oak Planks',
    solid: true,
    transparent: false,
    hardness: 1.2,
    tiles: { top: TILE.WOOD_PLANK, bottom: TILE.WOOD_PLANK, side: TILE.WOOD_PLANK },
  },
  [BLOCK.OAK_LOG]: {
    name: 'Oak Log',
    solid: true,
    transparent: false,
    hardness: 1.5,
    tiles: { top: TILE.OAK_LOG_TOP, bottom: TILE.OAK_LOG_TOP, side: TILE.OAK_LOG_SIDE },
  },
  [BLOCK.OAK_LEAVES]: {
    name: 'Oak Leaves',
    solid: true,
    transparent: true,
    hardness: 0.3,
    tiles: { top: TILE.OAK_LEAVES, bottom: TILE.OAK_LEAVES, side: TILE.OAK_LEAVES },
  },
  [BLOCK.SAND]: {
    name: 'Sand',
    solid: true,
    transparent: false,
    hardness: 0.5,
    tiles: { top: TILE.SAND, bottom: TILE.SAND, side: TILE.SAND },
  },
  [BLOCK.WATER]: {
    name: 'Water',
    solid: false,
    transparent: true,
    fluid: true,
    tiles: { top: TILE.WATER, bottom: TILE.WATER, side: TILE.WATER },
  },
  [BLOCK.GLASS]: {
    name: 'Glass',
    solid: true,
    transparent: true,
    hardness: 0.35,
    tiles: { top: TILE.GLASS, bottom: TILE.GLASS, side: TILE.GLASS },
  },
  [BLOCK.BRICK]: {
    name: 'Bricks',
    solid: true,
    transparent: false,
    hardness: 2.2,
    tiles: { top: TILE.BRICK, bottom: TILE.BRICK, side: TILE.BRICK },
  },
  [BLOCK.BEDROCK]: {
    name: 'Bedrock',
    solid: true,
    transparent: false,
    unbreakable: true,
    tiles: { top: TILE.BEDROCK, bottom: TILE.BEDROCK, side: TILE.BEDROCK },
  },
  [BLOCK.COAL_ORE]: {
    name: 'Coal Ore',
    solid: true,
    transparent: false,
    hardness: 2.5,
    tiles: { top: TILE.COAL_ORE, bottom: TILE.COAL_ORE, side: TILE.COAL_ORE },
  },
  [ITEM.HELMET_STONE]: {
    name: 'Stone Helmet',
    armorSlot: 'helmet',
    defense: 2,
    icon: '🪖',
  },
  [ITEM.CHEST_STONE]: {
    name: 'Stone Chestplate',
    armorSlot: 'chestplate',
    defense: 4,
    icon: '🛡️',
  },
  [ITEM.LEGS_STONE]: {
    name: 'Stone Leggings',
    armorSlot: 'leggings',
    defense: 3,
    icon: '👖',
  },
  [ITEM.BOOTS_STONE]: {
    name: 'Stone Boots',
    armorSlot: 'boots',
    defense: 2,
    icon: '🥾',
  },
};

export function getBlockDrop(blockId) {
  if (blockId === BLOCK.GRASS) return BLOCK.DIRT;
  if (blockId === BLOCK.STONE) return BLOCK.COBBLESTONE;
  return blockId;
}

export function isPlaceableBlock(id) {
  const data = BLOCK_DATA[id];
  return id > 0 && id < 100 && Boolean(data?.solid || data?.fluid);
}

export const DEFAULT_HOTBAR_BLOCKS = [
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.STONE,
  BLOCK.COBBLESTONE,
  BLOCK.WOOD_PLANK,
  BLOCK.OAK_LOG,
  BLOCK.OAK_LEAVES,
  BLOCK.SAND,
  BLOCK.GLASS,
];

export const INVENTORY_BLOCKS = [
  BLOCK.GRASS,
  BLOCK.DIRT,
  BLOCK.STONE,
  BLOCK.COBBLESTONE,
  BLOCK.WOOD_PLANK,
  BLOCK.OAK_LOG,
  BLOCK.OAK_LEAVES,
  BLOCK.SAND,
  BLOCK.GLASS,
  BLOCK.WATER,
  BLOCK.BRICK,
  BLOCK.COAL_ORE,
  BLOCK.BEDROCK,
];

export function isSolid(id) {
  return Boolean(BLOCK_DATA[id]?.solid);
}

export function isTransparent(id) {
  return Boolean(BLOCK_DATA[id]?.transparent);
}

export function isFluid(id) {
  return Boolean(BLOCK_DATA[id]?.fluid);
}

export function getBlockTile(id, faceDir) {
  const tiles = BLOCK_DATA[id]?.tiles;
  if (!tiles) return 0;
  if (faceDir === 'top') return tiles.top;
  if (faceDir === 'bottom') return tiles.bottom;
  return tiles.side;
}
