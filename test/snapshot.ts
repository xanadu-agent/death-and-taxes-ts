import { ENTITY_CLASSES, Enemy, Message, Player, Transition, type Entity } from '../src/sim/entities/index.ts';
import type { World } from '../src/sim/World.ts';

// Positions in the original's resource tables
export const OBJECTS: Record<string, number> = {
  oPlayer: 0, oGun: 2, oBullet: 3, oTransition: 4, oCoin: 7, oPit: 8, oParticle: 9, oText: 11, oZombie: 12, oZdog: 14,
};
const SPRITES = [
  'sPlayer_idle', 'sPlayer_walk', 'sPlayer_jump', 'sPlayer_hurt', 'sPlayer_ledge_grab', 'sLife', 'sDeath', 'sGun',
  'sBullet', 'sTrigger', 'sSolid', 'sTitlebg', 'sCoin', 'sPit', 'sParticle', 'sChest', 'sZombie', 'sZdog',
];
export const SOUNDS = [
  'aStep', 'aJump', 'aShot', 'aCoin', 'aHurt', 'aZombie', 'aZombie_explode', 'aCoin_explode', 'aGun_pickup', 'aZdog', 'aMusic',
];
export const ROOMS = ['rTitle', 'rOne', 'rTwo', 'rEnd'];
const MODES = ['off', 'next', 'goto', 'restart', 'intro'];
const STATES = ['moving', 'ledgegrab', 'noop', 'hurt', 'death'];

const number = (value: number) => String(Math.round(value * 1e6) / 1e6 || 0);
const toBgr = (rgb: number) => ((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16);

function describe(e: Entity): string {
  const values = [
    OBJECTS[e.object]!, e.x, e.y, SPRITES.indexOf(e.sprite!), e.frame, e.scaleX, e.scaleY, e.angle, ...e.velocity, toBgr(e.tint),
  ];
  if (e instanceof Player) values.push(e.xspd, e.yspd, STATES.indexOf(e.state));
  if (e instanceof Enemy) values.push(e.hp, e.flash);
  if (e instanceof Transition) values.push(MODES.indexOf(e.mode), e.closed);
  if (e instanceof Message) values.push(e.letters);
  return values.map(number).join(' ');
}

/** Everything that matters after a step, as text. tools/record-original.ts writes the same format. */
export function snapshot(world: World, sounds: string[], only?: string[]): string {
  const { hp, coins } = world.state;
  const { camera } = world;
  return [
    [ROOMS.indexOf(world.roomName), hp, coins, camera.x, camera.y].map(number).join(' '),
    sounds.map((s) => SOUNDS.indexOf(s)).join(' '),
    ...world.entities
      .filter((e) => e.object in OBJECTS && e.object in ENTITY_CLASSES && (!only || only.includes(e.object)))
      .filter((e) => !e.dead)
      .map(describe),
  ].join('|');
}

/** FNV-1a */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Small seeded random generator (mulberry32). The recorder gives the original game the same one. */
export function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

export interface Recording {
  room: string;
  seed: number;
  /** Only this object was compared, with collisions between objects off. */
  only?: string[];
  /** Per step, a digit adding up: left 1, right 2, down 4, jump 8 (hexadecimal). */
  keys: string;
  /** Per step, 1 while the mouse button is held. */
  fire: string;
  /** [step, x, y]: the mouse position in the room from that step on. */
  aims: [number, number, number][];
  /**
   * [step, x, y]: puts the player there before that step, unless hurt or dying.
   * With an object, x and y are relative to the first of those, if the room has one.
   */
  teleports: [step: number, x: number, y: number, object?: string][];
  /** Steps in which the restart key goes down. */
  restarts: number[];
  /** Level changes were switched off, to stay in one room. */
  sameRoom: boolean;
  /** One 8-digit hash per step. */
  hashes: string;
}
