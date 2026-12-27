/**
 * Replays the input recorded by tools/record-original.ts and requires every object to match the
 * original game on every step. If it fails, `npm run record -- --debug` saves the original's
 * snapshots in full, so the message can show what differs.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { ENTITY_CLASSES } from '../src/sim/entities/index.ts';
import { Random } from '../src/sim/Random.ts';
import { newGame, World } from '../src/sim/World.ts';
import { hash, seededRandom, snapshot, type Recording } from './snapshot.ts';

const dir = new URL('./recordings/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

test('there are recordings', () => expect(files.length).toBeGreaterThan(0));

test.each(files)('%s', (file) => {
  const recording: Recording = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
  const { room, seed, only, keys, fire, aims, teleports, restarts, sameRoom, hashes } = recording;
  const debugFile = new URL(`debug/${file}`, dir);
  const original: string[] | null = existsSync(debugFile) ? JSON.parse(readFileSync(debugFile, 'utf8')) : null;

  const state = newGame();
  const random = new Random(seededRandom(seed));
  let sounds: string[] = [];
  const everything = Object.keys(ENTITY_CLASSES);
  const objects = only ?? (sameRoom ? everything.filter((o) => o !== 'oLevelChange') : everything);
  // Replay with the health of the original game, so the recordings still match (see enemies.test.ts).
  let world = new World(room, state, { random, playSound: (name) => sounds.push(name), only: objects, originalHealth: true });
  let [aimX, aimY] = [0, 0];

  for (let step = 0; step < keys.length; step++) {
    sounds = [];
    const aim = aims.find((a) => a[0] === step);
    if (aim) [, aimX, aimY] = aim;
    const teleport = teleports.find((t) => t[0] === step);
    const player = world.player;
    const anchor = teleport?.[3] ? world.entities.find((e) => e.object === teleport[3]) : { x: 0, y: 0 };
    if (teleport && anchor && player && player.state !== 'hurt' && player.state !== 'death') {
      player.x = anchor.x + teleport[1];
      player.y = anchor.y + teleport[2];
      player.xspd = player.yspd = 0;
      player.state = 'moving';
    }

    const held = parseInt(keys[step]!, 16);
    const before = parseInt(keys[step - 1] ?? '0', 16);
    const restartPressed = restarts.includes(step);
    world.step({
      left: !!(held & 1), right: !!(held & 2), down: !!(held & 4), jump: !!(held & 8),
      fire: fire[step] === '1', aimX, aimY,
      restartPressed, anyKeyPressed: restartPressed || (held & ~before) !== 0,
    });
    if (world.exit) world = world.next();

    const actual = snapshot(world, sounds, only);
    if (hash(actual) === hashes.slice(step * 8, step * 8 + 8)) continue;
    if (original) expect(actual.split('|'), `step ${step}`).toEqual(original[step]!.split('|'));
    throw new Error(`Differs from the original at step ${step}. Port: ${actual}`);
  }
});
