/**
 * Checks the converted data against GameMaker's own compiled output: the data literal at the
 * top of the HTML5 export. Its field names are minified, hence the cryptic keys below.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { game } from '../src/data/index.ts';

function loadExport(): any {
  const js = readFileSync(new URL('../ld43/html5game/LD43.js', import.meta.url), 'utf8');
  const start = js.indexOf('var _53={') + 'var _53='.length;
  const literal = js.slice(start, js.indexOf('\n};', start) + 2);
  // The literal refers to functions defined later in the file; resolve them all to their names.
  const scope = new Proxy({}, { has: (_, k) => typeof k === 'string', get: (_, k) => (typeof k === 'string' ? k : undefined) });
  return new Function('scope', `with (scope) { return ${literal}; }`)(scope);
}

const gm = loadExport();
const byName = (list: any[]) => new Map<string, any>(list.filter(Boolean).map((x) => [x._83, x]));
const list = (pick: string): any[] =>
  Object.values(gm).find((v: any) => Array.isArray(v) && v.some((x) => x?._83 === pick)) as any[];

const sprites = byName(list('sPlayer_idle'));
const objects = list('oPlayer');
const rooms = byName(list('rOne'));

describe('sprites', () => {
  test.each(Object.keys(game.sprites).filter((n) => sprites.has(n)))('%s', (name) => {
    const e = sprites.get(name);
    const s = game.sprites[name]!;
    expect([s.width, s.height, s.originX, s.originY]).toEqual([e.width, e.height, e._l3 ?? 0, e._m3 ?? 0]);
    expect([s.bbox.left, s.bbox.right, s.bbox.top, s.bbox.bottom]).toEqual([e._n3 ?? 0, e._o3, e._p3 ?? 0, e._q3]);
    expect([s.frames, s.fps]).toEqual([e._s3.length, e._r3]);
  });
});

describe('rooms', () => {
  test('every original room is present', () => {
    // Rooms added after the migration (rThree) have no counterpart in the export.
    expect(Object.keys(game.rooms)).toEqual(expect.arrayContaining([...rooms.keys()]));
  });

  test.each(Object.keys(game.rooms).filter((n) => rooms.has(n)))('%s', (name) => {
    const e = rooms.get(name);
    const r = game.rooms[name]!;
    expect([r.width, r.height]).toEqual([e.width, e.height]);
    expect([r.view.width, r.view.height]).toEqual([e._q5[0]._r5, e._q5[0]._s5]);

    const instances = r.layers
      .flatMap((l) => (l.type === 'instances' ? l.instances : []))
      .sort((a, b) => a.order - b.order);
    expect(instances.map((i) => [i.object, i.x, i.y, i.scaleX, i.scaleY, Boolean(i.target)])).toEqual(
      e._v5.map((i: any) => [objects[i.index]._83, i.x, i.y, i.scaleX, i.scaleY, Boolean(i._O5)]),
    );

    expect(r.layers.map((l) => [l.name, l.depth])).toEqual(e._x5.map((l: any) => [l._83, l._y5]));
    for (const layer of r.layers) {
      if (layer.type !== 'tiles') continue;
      const tiles = e._x5.find((l: any) => l._83 === layer.name);
      const values = Object.values(tiles).find((v) => Array.isArray(v));
      expect(layer.tiles).toEqual(values);
    }
  });
});
