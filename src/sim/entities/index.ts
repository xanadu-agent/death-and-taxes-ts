import type { World } from '../World.ts';
import { Zdog, Zombie } from './enemies.ts';
import { Entity } from './Entity.ts';
import { Bullet, Chest, Coin, Gun, Pit } from './items.ts';
import { Particle } from './Particle.ts';
import { Player } from './Player.ts';

type EntityClass = new (world: World, object: string, x: number, y: number, depth: number) => Entity;

/** Objects that run in a World. Solids are plain boxes; oPlayerStats, oTransition and oText are not entities. */
export const ENTITY_CLASSES: Record<string, EntityClass> = {
  oPlayer: Player,
  oGun: Gun,
  oBullet: Bullet,
  oLevelChange: Entity,
  oCoin: Coin,
  oPit: Pit,
  oParticle: Particle,
  oChest: Chest,
  oZombie: Zombie,
  oZdog: Zdog,
};

export { Bullet, Chest, Coin, Entity, Gun, Particle, Pit, Player, Zdog, Zombie };
export { Enemy } from './enemies.ts';
