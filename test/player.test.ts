/** Replays the input recorded by tools/record-original.ts and compares every step with the original game. */
import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { game } from '../src/data/index.ts';
import { FollowCamera } from '../src/sim/FollowCamera.ts';
import { Player } from '../src/sim/Player.ts';
import { instancesOf, solidsOf } from '../src/sim/room.ts';

const dir = new URL('./fixtures/', import.meta.url);
const recordings = readdirSync(dir).filter((f) => f.startsWith('player-'));

// Indexes in the original's resource tables
const STATES = { moving: 0, ledgegrab: 1 };
const SPRITES = ['sPlayer_idle', 'sPlayer_walk', 'sPlayer_jump', 'sPlayer_hurt', 'sPlayer_ledge_grab'];
const SOUNDS = ['aStep', 'aJump'];

test('there are recordings', () => expect(recordings).toHaveLength(4));

test.each(recordings)('%s', (file) => {
  const { room: name, keys, teleports, rows } = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
  const room = game.rooms[name]!;
  const start = instancesOf(room, 'oPlayer')[0]!;
  let sounds = '';
  const player = new Player(start.x, start.y, solidsOf(room), (s) => (sounds += SOUNDS.indexOf(s)));
  const camera = new FollowCamera(room);

  rows.forEach((row: unknown[], step: number) => {
    const teleport = teleports.find((t: number[]) => t[0] === step);
    if (teleport) {
      [, player.x, player.y] = teleport;
      player.xspd = player.yspd = 0;
      player.state = 'moving';
    }
    const held = parseInt(keys[step], 16);
    sounds = '';
    player.step({ left: !!(held & 1), right: !!(held & 2), down: !!(held & 4), jump: !!(held & 8) });
    camera.step(player.x, player.y);

    const { x, y, xspd, yspd, state, facing, sprite, frame } = player;
    expect(
      [x, y, xspd, yspd, STATES[state], facing, SPRITES.indexOf(sprite), frame, sounds, camera.x, camera.y].map(
        (v) => (v === 0 ? 0 : v), // -0 and 0 are the same here
      ),
      `step ${step}`,
    ).toEqual(row);
  });
});
