/**
 * rThree, the gauntlet room between rTwo and rEnd. The recordings predate it, so these tests play
 * the room directly: a bot run clears the three pits and reaches the exit, the coins sit where the
 * run passes through them, and a fall into a pit costs one heart.
 */
import { expect, test } from 'vitest';
import { game } from '../src/data/index.ts';
import { NO_INPUT } from '../src/sim/input.ts';
import { Random } from '../src/sim/Random.ts';
import { newGame, World } from '../src/sim/World.ts';
import { seededRandom } from './snapshot.ts';

/** Left edge of each pit gap. */
const PIT_LEFTS = [384, 704, 1024];

/** Only these placed objects: without enemies the bot run below is deterministic. */
const NO_ENEMIES = ['oPlayer', 'oPit', 'oCoin', 'oLevelChange', 'oTransition'];

/**
 * Holds right, jumping shortly before each pit and over any enemy close ahead, like a player would.
 * Returns the hearts at the step the exit trigger takes control away, or null if the exit never
 * fires.
 */
function run(world: World, maxSteps: number): number | null {
  let holdingJump = false;
  let hpAtExit: number | null = null;
  for (let step = 0; step < maxSteps && !world.exit; step++) {
    const player = world.player!;
    const grounded = player.state === 'moving' && player.yspd === 0 && player.hitsSolid(player.x, player.y + 1);
    const nearPit = PIT_LEFTS.some((left) => player.x >= left - 20 && player.x < left + 11);
    const enemyAhead = world.entities.some(
      (e) => (e.object === 'oZombie' || e.object === 'oZdog') && !e.dead && e.x > player.x && e.x - player.x < 80,
    );
    // Keep jump held until the rise slows, or the jump is cut short.
    holdingJump = (grounded && (nearPit || enemyAhead)) || (holdingJump && player.yspd < -6);
    world.step({ ...NO_INPUT, right: true, jump: holdingJump });
    if (hpAtExit === null && !player.hasControl) hpAtExit = world.state.hp;
  }
  return hpAtExit;
}

const exitTarget = (room: string): string =>
  game.rooms[room]!
    .layers.flatMap((l) => (l.type === 'instances' ? l.instances : []))
    .find((i) => i.object === 'oLevelChange')!
    .target!;

test('the path runs rTwo, rThree, rEnd', () => {
  expect(game.roomOrder).toEqual(['rTitle', 'rOne', 'rTwo', 'rThree', 'rEnd']);
  expect(exitTarget('rTwo')).toBe('rThree');
  expect(exitTarget('rThree')).toBe('rEnd');
});

test('rThree starts the player on the floor with full health', () => {
  const world = new World('rThree', newGame());
  expect(world.player!.x).toBe(64);
  expect(world.player!.y).toBe(448);
  expect(world.state.hp).toBe(3);
});

test('a run clears the pits, takes the coins along the way and reaches rEnd', () => {
  const world = new World('rThree', newGame(), { random: new Random(seededRandom(7)), only: NO_ENEMIES });
  run(world, 1200);
  expect(world.exit?.room).toBe('rEnd');
  expect(world.state.hp).toBe(3);
  // All coins except the two above the enemies, which need a jump of their own.
  expect(world.state.coins).toBe(11);
});

test('falling into a pit costs one heart and throws the player back out', () => {
  const world = new World('rThree', newGame(), { random: new Random(seededRandom(7)), only: ['oPlayer', 'oPit'] });
  for (let step = 0; step < 200 && world.state.hp === 3; step++) world.step({ ...NO_INPUT, right: true });
  expect(world.state.hp).toBe(2);
  for (let step = 0; step < 120; step++) world.step(NO_INPUT);
  expect(world.player!.state).toBe('moving');
  expect(world.state.hp).toBe(2);
});

test('an enemy at the exit cannot drain hearts while the transition runs', () => {
  // On some seeds the last zombie is still touching the player when the exit trigger fires. The
  // bars take ~51 steps to close; without the transition guard the zombie hits again on every one
  // of them and the hearts run down to -10.
  for (let seed = 1; seed <= 100; seed++) {
    const world = new World('rThree', newGame(), { random: new Random(seededRandom(seed)) });
    const hpAtExit = run(world, 1500);
    expect(world.exit?.room, `seed ${seed}`).toBe('rEnd');
    expect(world.state.hp, `seed ${seed}`).toBe(hpAtExit);
  }
}, 60000);