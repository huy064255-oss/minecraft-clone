import { BLOCK, BLOCK_DATA } from './blocks.js';
import { GAME_MODES } from './player.js';

const MODE_ALIASES = {
  s: 'survival',
  survival: 'survival',
  0: 'survival',
  c: 'creative',
  creative: 'creative',
  1: 'creative',
  a: 'adventure',
  adventure: 'adventure',
  2: 'adventure',
  sp: 'spectator',
  spectator: 'spectator',
  3: 'spectator',
};

export function executeChatCommand(rawInput, ctx) {
  const parts = rawInput.slice(1).trim().split(/\s+/);
  const cmd = (parts[0] || '').toLowerCase();
  const args = parts.slice(1);

  switch (cmd) {
    case 'help': {
      ctx.systemMsg(
        'Commands: /help, /gamemode <survival|creative|adventure|spectator>, /tp <x> <y> <z>, /spawn, /give <block>, /heal, /seed, /clear'
      );
      return true;
    }

    case 'gamemode':
    case 'gm': {
      const arg = (args[0] || '').toLowerCase();
      const targetMode = MODE_ALIASES[arg];
      if (!targetMode || !GAME_MODES.includes(targetMode)) {
        ctx.systemMsg('Usage: /gamemode <survival|creative|adventure|spectator>');
        return true;
      }
      ctx.setGameMode(targetMode);
      ctx.systemMsg(`Set game mode to ${targetMode}.`);
      return true;
    }

    case 'tp': {
      if (args.length < 3) {
        ctx.systemMsg('Usage: /tp <x> <y> <z>');
        return true;
      }
      const x = Number(args[0]);
      const y = Number(args[1]);
      const z = Number(args[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        ctx.systemMsg('Invalid coordinates.');
        return true;
      }
      ctx.player.position.set(x, y, z);
      ctx.player.velocity.set(0, 0, 0);
      ctx.player.fallStartY = null;
      ctx.player.syncCamera();
      ctx.systemMsg(`Teleported to ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}.`);
      return true;
    }

    case 'spawn': {
      ctx.player.spawnAt(8, 8);
      ctx.systemMsg('Teleported to world spawn.');
      return true;
    }

    case 'heal': {
      ctx.player.health = ctx.player.maxHealth;
      ctx.player.oxygen = ctx.player.maxOxygen;
      ctx.systemMsg('Restored full health and oxygen.');
      return true;
    }

    case 'seed': {
      ctx.systemMsg(`World Seed: ${ctx.world.seed}`);
      return true;
    }

    case 'give': {
      const query = args.join('_').toLowerCase();
      if (!query) {
        ctx.systemMsg('Usage: /give <block_name> (e.g. /give brick, /give glass)');
        return true;
      }
      const match = Object.entries(BLOCK).find(([key, id]) => {
        if (id === BLOCK.AIR || id === BLOCK.WATER) return false;
        const name = BLOCK_DATA[id]?.name?.toLowerCase().replace(/\s+/g, '_') || '';
        return key.toLowerCase() === query || name === query || name.includes(query);
      });
      if (!match) {
        ctx.systemMsg(`Unknown block "${args.join(' ')}".`);
        return true;
      }
      const blockId = match[1];
      ctx.giveBlock(blockId);
      ctx.systemMsg(`Equipped ${BLOCK_DATA[blockId].name} in current hotbar slot.`);
      return true;
    }

    case 'clear': {
      ctx.clearChat();
      return true;
    }

    default: {
      ctx.systemMsg(`Unknown command "/${cmd}". Type /help for a list of commands.`);
      return true;
    }
  }
}
