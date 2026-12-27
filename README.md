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
- `tools/convert.ts` - converts the GameMaker project (`npm run convert -- <path>`, default `../Death-and-Taxes`).
- `test/` - checks the converted data against GameMaker's own compiled output.
- `ld43/` - the original HTML5 export, kept as a playable reference. Not part of the build.

## Status

Rooms are drawn, nothing moves yet. Keys: `1`-`4` switch room, arrows pan, `H` shows collision boxes.
