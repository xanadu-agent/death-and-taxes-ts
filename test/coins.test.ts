/**
 * The gameplay changes: every 10 coins heals a heart, and the ending message tallies the coins
 * handed in at the chest.
 */
import { expect, test } from 'vitest';
import { Message } from '../src/sim/entities/index.ts';
import { NO_INPUT } from '../src/sim/input.ts';
import { newGame, World } from '../src/sim/World.ts';

/** Spawns `count` coins on the player and steps once, so all the pickups happen in one step. */
function collect(world: World, count: number) {
  for (let i = 0; i < count; i++) world.spawn('oCoin', world.player!.x, world.player!.y, 'Coins');
  world.step(NO_INPUT);
}

test('every 10 coins heals a heart', () => {
  const world = new World('rOne', newGame(), { only: ['oPlayer'] });
  world.state.hp = 1;
  collect(world, 10);
  expect(world.state.coins).toBe(10);
  expect(world.state.hp).toBe(2);
});

test('9 coins do not heal', () => {
  const world = new World('rOne', newGame(), { only: ['oPlayer'] });
  world.state.hp = 1;
  collect(world, 9);
  expect(world.state.coins).toBe(9);
  expect(world.state.hp).toBe(1);
});

test('coins never heal above the maximum', () => {
  const world = new World('rOne', newGame(), { only: ['oPlayer'] });
  collect(world, 10);
  expect(world.state.coins).toBe(10);
  expect(world.state.hp).toBe(world.state.maxHp);
});

test('the ending message tallies the coins handed in', () => {
  const world = new World('rEnd', newGame(), { only: ['oPlayer', 'oChest'] });
  world.state.coins = 43;
  const chest = world.entities.find((e) => e.object === 'oChest')!;
  world.player!.x = chest.x;
  world.player!.y = chest.y;
  world.step(NO_INPUT);

  const message = world.entities.find((e): e is Message => e instanceof Message)!;
  expect(message.found).toBe(43);
  expect(world.state.coins).toBe(0);
  expect(message.letters).toBe(83);

  // Complete from the first step: RoomScene draws a message once, when it is new.
  expect(message.text).toBe(`${Message.TEXT}You found 43 of 57 coins!`);

  // The chest fires again on every step the player stays on it; every message shows the same tally.
  for (let step = 0; step < 120; step++) world.step(NO_INPUT);
  const stacked = world.entities.filter((e): e is Message => e instanceof Message);
  expect(stacked.length).toBeGreaterThan(1);
  expect(stacked.every((m) => m.text === message.text)).toBe(true);
});