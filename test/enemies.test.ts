/**
 * The gameplay change: zombies die from three shots instead of four. The recordings replay with
 * the original health (original.test.ts); the game itself uses the new value.
 */
import { expect, test } from 'vitest';
import { Enemy } from '../src/sim/entities/index.ts';
import { newGame, World } from '../src/sim/World.ts';

/** The first enemy of this kind in rTwo, which has both zombies and zdogs. */
const enemyOf = (world: World, object: string): Enemy =>
  world.entities.find((e): e is Enemy => e.object === object && e instanceof Enemy)!;

test('a zombie survives two shots and dies from the third', () => {
  const zombie = enemyOf(new World('rTwo', newGame()), 'oZombie');
  zombie.shot();
  zombie.shot();
  expect(zombie.dead).toBe(false);
  zombie.shot();
  expect(zombie.dead).toBe(true);
});

test('a zdog still dies from the third shot', () => {
  const zdog = enemyOf(new World('rTwo', newGame()), 'oZdog');
  zdog.shot();
  zdog.shot();
  expect(zdog.dead).toBe(false);
  zdog.shot();
  expect(zdog.dead).toBe(true);
});