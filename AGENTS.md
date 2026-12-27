# AGENTS.md

Instructions for coding agents. Read all of this before changing anything.

## What this is

A small 2D platform game in TypeScript, using Phaser 4 and Vite. It is a finished port of a GameMaker game.
The git tag `migration-complete` marks the point where it behaved exactly like the original.

## Commands

Run from the repository root.

| Task | Command | Notes |
|---|---|---|
| Install | `npm install` | |
| Type check | `npm run typecheck` | |
| All tests | `npm test` | about 5 seconds |
| Some tests | `npx vitest run -t movement-rOne` | matches test names |
| Build | `npm run build` | type checks, then writes `dist/` |
| Play | `npm run dev` | never exits: run it in the background and stop it afterwards |

There is no linter or formatter. Match the style of the surrounding code.

**A change is done when `npm test` and `npm run build` both pass.** If one fails, say so and show the output.

## Where things are

| Path | Contents |
|---|---|
| `src/sim/` | All game rules. No Phaser, no browser APIs. |
| `src/sim/World.ts` | One visit to a room: step order, collisions, changing rooms |
| `src/sim/entities/` | One class per kind of object |
| `src/sim/entities/index.ts` | `ENTITY_CLASSES`: maps object names such as `oZombie` to classes |
| `src/scenes/RoomScene.ts` | Reads input, runs the `World`, draws it, plays sound |
| `src/scenes/HudScene.ts` | Title text, hearts, coins, black transition bars |
| `src/data/game.json` | Rooms, sprites, objects and sound volumes. Types are in `src/data/types.ts`. |
| `public/assets/` | Sprite strips, bitmap fonts, sounds |
| `test/original.test.ts` | Replays recorded input and compares every object with the original game |
| `test/export.test.ts` | Compares `game.json` with the original game's data |
| `tools/` | Migration tools. Rarely needed now. |
| `ld43/` | The original game, for reference |

Which file to change:

- Player movement, ledge grab, getting hurt: `entities/Player.ts`
- Zombies and zdogs: `entities/enemies.ts`
- Coins, pits, chest, gun, bullets: `entities/items.ts`
- Level exits, transitions, end message: `entities/flow.ts`
- Anything about how it looks: `src/scenes/`

## Rules

1. **Keep `src/sim/` free of Phaser and browser APIs.** The tests run it in Node.
2. **Game rules go in `src/sim/`, drawing goes in `src/scenes/`.** Scenes must not change game state, except
   by calling `world.step()` and `world.next()`.
3. **Use `this.world.random` in `src/sim/`, never `Math.random()`.** An extra, missing or reordered random call
   breaks the recorded tests.
4. **Speeds are in pixels per step, at 60 steps per second.** Do not multiply by delta time.
5. **Do not use Phaser's physics.** Collisions are in `src/sim/collision.ts` and `Entity.ts`.
6. **Do not "clean up" code that looks odd in `src/sim/`.** Rounding halves to even, `PI = 3.14159265`, unused
   random numbers, the order of events and the order of statements all copy the original on purpose.
7. **Never edit anything in `ld43/`.**
8. **Never edit files in `test/recordings/` by hand.**
9. **Do not run `npm run convert`.** It overwrites `src/data/game.json` and `public/assets/` with the original's
   data, and needs a separate repository.
10. **Ask before adding a dependency.**

Do not open or search `ld43/html5game/LD43.js`: it is over 1 MB of minified code. Avoid printing all of
`src/data/game.json` or `test/recordings/*.json` too. Exclude these when searching, for example:

    git grep -n "yspd" -- src test/*.ts tools

## TypeScript

- Import local files with their extension: `import { World } from './World.ts'`.
- `enum`, `namespace` and constructor parameter properties are not allowed (`erasableSyntaxOnly`).
- Indexing an array or record can give `undefined` (`noUncheckedIndexedAccess`). Handle it, or use `!` when it
  clearly cannot happen.
- Mark overridden methods with `override`, as the existing classes do.

## When `test/original.test.ts` fails

The recordings contain what the *original* game did. First decide which case you are in:

- **You did not mean to change gameplay** (refactoring, drawing, tooling): your change has a bug. Fix the code,
  not the test.
- **The task was to change gameplay:** the failure is expected, because the port should no longer match there.
  1. Check that only recordings affected by your change fail.
  2. Tell the user which ones fail and why, and ask before deleting them.
  3. Add a normal test for the new behaviour.

`npm run record` does not help in the second case: it records the original again, not your change.

| Recordings | Cover |
|---|---|
| `movement-*` | Only the player: running, jumping, ledge grabs. Keep these unless player movement itself changes. |
| `rOne-*`, `rTwo-*`, `rEnd` | Everything, starting in one room |
| `game-*` | The whole game from the title screen |

## Recipes

**New kind of object**

1. Write a class that extends `Entity` (or `Enemy`, for something that can be shot and stomped).
2. Add it to `ENTITY_CLASSES`.
3. In `game.json`, add it to `objects`, and its sprite to `sprites` if that is new. The image goes in
   `public/assets/sprites/<name>.png`, with all frames side by side.
4. Place it in a room: add an instance to one of the room's `instances` layers, with an `order` higher than any
   other in that room.
5. If it reacts to touching something, add the pair to `COLLISIONS` in `World.ts` and implement `onCollision`.

**Level change:** edit the room in `game.json`. Walls are separate from their looks: `oSolid` instances block
the player, the `tiles` layer is what you see. Change both. `test/export.test.ts` then fails for that room, because
it compares with the original; handle it like a failing recording.

**Test for new behaviour:** create a `World`, call `step()` and check the result. No browser is needed:

    import { expect, test } from 'vitest';
    import { NO_INPUT } from '../src/sim/input.ts';
    import { newGame, World } from '../src/sim/World.ts';

    test('the player walks right', () => {
      const world = new World('rOne', newGame());
      const start = world.player!.x;
      for (let i = 0; i < 30; i++) world.step({ ...NO_INPUT, right: true });
      expect(world.player!.x).toBeGreaterThan(start);
    });

**Checking by eye:** with `npm run dev`, `/?room=rTwo` opens a room directly (`rTitle`, `rOne`, `rTwo`, `rEnd`) and
`/?room=rTwo&boxes` also shows collision boxes.

## Git

Commit only when asked. Never move or delete the tag `migration-complete`.
