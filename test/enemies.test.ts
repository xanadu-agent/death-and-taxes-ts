/** Enemy health: a zombie dies from the third shot, a zdog from the third as it always did. */
import { expect, test } from 'vitest';
import { Enemy } from '../src/sim/entities/index.ts';
import { newGame, World } from '../src/sim/World.ts';

function enemyIn(room: string, object: string): Enemy {
  const world = new World(room, newGame());
  const entity = world.entities.find((e) => e.object === object);
  if (!(entity instanceof Enemy)) throw new Error(`${object} is missing in ${room}`);
  return entity;
}

test('a zombie survives two shots and dies from the third', () => {
  const zombie = enemyIn('rOne', 'oZombie');
  zombie.shot();
  zombie.shot();
  expect(zombie.dead).toBe(false);
  zombie.shot();
  expect(zombie.dead).toBe(true);
});

test('a zdog dies from the same shot as before, the third', () => {
  const zdog = enemyIn('rTwo', 'oZdog');
  zdog.shot();
  zdog.shot();
  expect(zdog.dead).toBe(false);
  zdog.shot();
  expect(zdog.dead).toBe(true);
});