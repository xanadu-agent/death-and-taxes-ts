/**
 * Converts the archived GameMaker Studio 2 project into JSON and sprite strips.
 *
 *   npm run convert -- [path to the GameMaker project]     (default: ../Death-and-Taxes)
 *
 * It throws on GameMaker features the game doesn't use, instead of dropping them silently.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import type { GameData, InstanceData, LayerData } from '../src/data/types.ts';

const root = resolve(import.meta.dirname, '..');
const project = resolve(process.argv[2] ?? join(root, '../Death-and-Taxes'));
const exported = join(root, 'ld43/html5game');
const assets = join(root, 'public/assets');
const NONE = '00000000-0000-0000-0000-000000000000';

// The .yy files are untyped JSON with many fields; `any` stays inside this script.
type Yy = any;

/** Parse a .yy file, which may have a BOM and trailing commas. */
function readYy(...path: string[]): Yy {
  const text = readFileSync(join(project, ...path), 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(text.replace(/,(\s*[}\]])/g, '$1'));
}

const readAll = (kind: string): Yy[] =>
  readdirSync(join(project, kind)).map((name) => readYy(kind, name, `${name}.yy`));

function requireThat(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Error(message);
}

/** GameMaker stores colours as ABGR; return 0xRRGGBB. */
const toRgb = (c: number) => ((c & 0xff) << 16) | (c & 0xff00) | ((c >>> 16) & 0xff);

const yySprites = readAll('sprites');
const yyObjects = readAll('objects');
const yyTilesets = readAll('tilesets');
const yyRooms = readAll('rooms');
const names = new Map<string, string>(
  [...yySprites, ...yyObjects, ...yyTilesets, ...yyRooms].map((r) => [r.id, r.name]),
);

function nameOf(id: string): string | null {
  if (id === NONE) return null;
  const name = names.get(id);
  requireThat(name !== undefined, `Unknown resource id ${id}`);
  return name;
}

const data: GameData = { roomOrder: [], sprites: {}, objects: {}, tilesets: {}, fonts: [], sounds: {}, rooms: {} };

// Sprites: one horizontal strip per sprite.
mkdirSync(join(assets, 'sprites'), { recursive: true });
for (const s of yySprites) {
  requireThat(s.colkind === 1 && !s.sepmasks, `${s.name}: only rectangular masks are supported`);
  requireThat(s.playbackSpeedType === 0, `${s.name}: playback speed must be in frames per second`);
  const strip = new PNG({ width: s.width * s.frames.length, height: s.height });
  s.frames.forEach((frame: Yy, i: number) => {
    const png = PNG.sync.read(readFileSync(join(project, 'sprites', s.name, `${frame.id}.png`)));
    PNG.bitblt(png, strip, 0, 0, s.width, s.height, i * s.width, 0);
  });
  writeFileSync(join(assets, 'sprites', `${s.name}.png`), PNG.sync.write(strip));
  data.sprites[s.name] = {
    width: s.width,
    height: s.height,
    originX: s.xorig,
    originY: s.yorig,
    bbox: { left: s.bbox_left, top: s.bbox_top, right: s.bbox_right, bottom: s.bbox_bottom },
    frames: s.frames.length,
    fps: s.playbackSpeed,
  };
}

for (const o of yyObjects) {
  requireThat(o.maskSpriteId === NONE, `${o.name}: separate collision masks are not supported`);
  data.objects[o.name] = {
    sprite: nameOf(o.spriteId),
    parent: nameOf(o.parentObjectId),
    visible: o.visible,
    persistent: o.persistent,
  };
}

for (const t of yyTilesets) {
  requireThat(!t.tilexoff && !t.tileyoff && !t.tilehsep && !t.tilevsep, `${t.name}: tile spacing is not supported`);
  data.tilesets[t.name] = { image: nameOf(t.spriteId)!, tileWidth: t.tilewidth, tileHeight: t.tileheight };
}

// Fonts: GameMaker's own glyph images, described in the BMFont format Phaser reads. The game needs no
// installed fonts this way. Kerning is left out because the original doesn't apply it either.
mkdirSync(join(assets, 'fonts'), { recursive: true });
for (const f of readAll('fonts')) {
  copyFileSync(join(project, 'fonts', f.name, `${f.name}.png`), join(assets, 'fonts', `${f.name}.png`));
  const glyphs: Yy[] = f.glyphs.map((g: Yy) => g.Value);
  const lineHeight = Math.max(...glyphs.map((g) => g.h));
  const chars = glyphs.map(
    (g) =>
      `<char id="${g.character}" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" ` +
      `xoffset="${g.offset}" yoffset="0" xadvance="${g.shift}" page="0"/>`,
  );
  writeFileSync(
    join(assets, 'fonts', `${f.name}.xml`),
    `<?xml version="1.0"?>\n<font>\n<info face="${f.name}" size="${lineHeight}"/>\n` +
      `<common lineHeight="${lineHeight}"/>\n<chars count="${chars.length}">\n${chars.join('\n')}\n</chars>\n</font>\n`,
  );
  data.fonts.push(f.name);
}

// Sounds: volumes from the project, compressed audio from the HTML5 export.
mkdirSync(join(assets, 'sounds'), { recursive: true });
for (const s of readAll('sounds')) {
  data.sounds[s.name] = { volume: s.volume };
  for (const ext of ['ogg', 'mp3']) {
    copyFileSync(join(exported, `${s.name}.${ext}`), join(assets, 'sounds', `${s.name}.${ext}`));
  }
}

/** The only creation code in the game is `target = <room>;` on level changes. */
function creationTarget(room: string, file: string): string | undefined {
  if (!file) return undefined;
  const path = join(project, 'rooms', room, file);
  if (!existsSync(path)) {
    console.warn(`warning: ${room}/${file} is referenced but missing (it is empty in the HTML5 export)`);
    return undefined;
  }
  const code = readFileSync(path, 'utf8').replace(/^\uFEFF/, '').trim();
  const match = /^target\s*=\s*(\w+);?$/.exec(code);
  requireThat(match !== null, `${room}/${file}: unsupported creation code: ${code}`);
  return match[1];
}

for (const r of yyRooms) {
  const order = new Map<string, number>(r.instanceCreationOrderIDs.map((id: string, i: number) => [id, i]));

  const layers = r.layers.map((l: Yy): LayerData => {
    requireThat(l.visible && !l.layers?.length && !l.x && !l.y, `${r.name}/${l.name}: unsupported layer settings`);
    const base = { name: l.name as string, depth: l.depth as number };
    switch (l.modelName) {
      case 'GMRInstanceLayer':
        return {
          type: 'instances',
          ...base,
          instances: l.instances.map((i: Yy): InstanceData => {
            requireThat(!i.ignore && i.rotation === 0, `${r.name}/${i.name}: unsupported instance settings`);
            requireThat(order.has(i.id), `${r.name}/${i.name}: not in the creation order`);
            const target = creationTarget(r.name, i.creationCodeFile);
            return {
              object: nameOf(i.objId)!,
              x: i.x,
              y: i.y,
              scaleX: i.scaleX,
              scaleY: i.scaleY,
              order: order.get(i.id)!,
              ...(target && { target }),
            };
          }),
        };
      case 'GMRTileLayer': {
        const tiles: number[] = l.tiles.TileSerialiseData.map((t: number) => {
          if (t === 0x80000000 || t === -0x80000000) return 0; // never painted
          requireThat(t >= 0 && t < 0x80000, `${r.name}/${l.name}: flipped or rotated tiles are not supported`);
          return t;
        });
        const { SerialiseWidth: columns, SerialiseHeight: rows } = l.tiles;
        requireThat(tiles.length === columns * rows, `${r.name}/${l.name}: wrong tile count`);
        return { type: 'tiles', ...base, tileset: nameOf(l.tilesetId)!, columns, rows, tiles };
      }
      case 'GMRBackgroundLayer':
        requireThat(l.spriteId === NONE, `${r.name}/${l.name}: background sprites are not supported`);
        return { type: 'background', ...base, color: toRgb(l.colour.Value) };
      default:
        throw new Error(`${r.name}/${l.name}: unsupported layer type ${l.modelName}`);
    }
  });

  const view = r.views[0];
  data.rooms[r.name] = {
    width: r.roomSettings.Width,
    height: r.roomSettings.Height,
    view: {
      width: view.wview,
      height: view.hview,
      follow: nameOf(view.objId),
      borderX: view.hborder,
      borderY: view.vborder,
    },
    layers,
  };
}

// Start at the title and follow the level changes.
for (let room: string | undefined = 'rTitle'; room; ) {
  data.roomOrder.push(room);
  if (room === 'rTitle') {
    room = 'rOne'; // set in oPlayerStats' Step event
    continue;
  }
  room = data.rooms[room]!.layers
    .flatMap((l) => (l.type === 'instances' ? l.instances : []))
    .find((i) => i.target)?.target;
}

// Keep number arrays (tiles) on one line so the file stays readable.
const json = JSON.stringify(data, null, 2).replace(/\[[\d,\s]+\]/g, (a) => a.replace(/\s+/g, ''));
writeFileSync(join(root, 'src/data/game.json'), json + '\n');
console.log(
  `Converted ${yySprites.length} sprites, ${yyObjects.length} objects, ${yyRooms.length} rooms ` +
    `(${data.roomOrder.join(' -> ')}) and ${Object.keys(data.sounds).length} sounds.`,
);
