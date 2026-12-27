# Death and Taxes (TypeScript)

A TypeScript port of [Death and Taxes](https://github.com/dreadzilla/Death-and-Taxes), a platform game
made in 48 hours with GameMaker Studio 2 for Ludum Dare 43. Built with Phaser and Vite.

    npm install
    npm run dev        # the port at /, the original at /ld43/index.html
    npm test
    npm run build

## Layout

- `src/` - the game. `src/data/game.json` is generated; don't edit it by hand.
- `public/assets/` - sprite strips and sounds, also generated.
- `src/sim/` - game rules without Phaser, so they can be tested directly.
- `tools/convert.ts` - converts the GameMaker project (`npm run convert -- <path>`, default `../Death-and-Taxes`).
- `tools/record-original.ts` - plays scripted input in the original game and records every object
  (`npm run record`, needs Google Chrome).
- `test/` - checks the port against those recordings, and the converted data against GameMaker's own compiled output.
- `ld43/` - the original HTML5 export, kept as a playable reference. Not part of the build.

## Status

The rooms are playable: the player, enemies, pits, coins, the gun and the chest behave as in the original.
Level changes, the title and end screens, the HUD, transitions and music are still to come.

Keys: `A`/`D` move, `space` jumps, `S` lets go of a ledge, the mouse aims and fires. While developing,
`1`-`4` start a new game in that room and `H` shows collision boxes.
