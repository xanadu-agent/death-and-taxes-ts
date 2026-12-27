/**
 * Plays scripted input in the original HTML5 export and records the player on every step.
 * test/player.test.ts replays the same input in the port and expects identical results.
 *
 *   npm run record        (needs Google Chrome; takes about 30 seconds)
 *
 * Enemies, pits, coins and level changes are switched off so only movement is measured. The script
 * regularly puts the player next to a random solid, to cover many walls and ledges.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import json from '../src/data/game.json' with { type: 'json' };
import type { GameData } from '../src/data/types.ts';
import { boxOf, overlaps } from '../src/sim/collision.ts';

const STEPS = 1200;
const root = resolve(import.meta.dirname, '..');
const game = json as unknown as GameData;

const RUNS = [
  { name: 'rOne', room: 'rOne', roomIndex: 1, seed: 1 },
  { name: 'rTwo-a', room: 'rTwo', roomIndex: 2, seed: 2 },
  { name: 'rTwo-b', room: 'rTwo', roomIndex: 2, seed: 3 },
  { name: 'rEnd', room: 'rEnd', roomIndex: 3, seed: 4 },
];

/** Small seeded random generator (mulberry32), so recordings are repeatable. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

interface Script {
  /** Per step, a digit adding up: left 1, right 2, down 4, jump 8 (hexadecimal). */
  keys: string;
  /** [step, x, y]: moves the player before that step. */
  teleports: [number, number, number][];
}

function makeScript(roomName: string, seed: number): Script {
  const rnd = random(seed);
  const int = (low: number, high: number) => low + Math.floor(rnd() * (high - low + 1));
  const room = game.rooms[roomName]!;
  const solids = room.layers
    .flatMap((l) => (l.type === 'instances' ? l.instances : []))
    .filter((i) => i.object === 'oSolid')
    .map((i) => boxOf(game.sprites['sSolid']!, i.x, i.y, i.scaleX, i.scaleY));

  const keys = new Array<number>(STEPS).fill(0);
  const hold = (from: number, length: number, key: number) => {
    for (let i = from; i < Math.min(from + length, STEPS); i++) keys[i]! |= key;
  };
  const teleports: Script['teleports'] = [];

  for (let start = 0; start < STEPS; start += 100) {
    let toward = int(1, 2);
    if (start > 0) {
      for (let attempt = 0; attempt < 1000; attempt++) {
        const solid = solids[int(0, solids.length - 1)]!;
        toward = int(1, 2); // key to walk toward the solid
        const x = toward === 2 ? solid.left - int(25, 60) : solid.right + int(25, 60);
        const y = solid.top - int(10, 90);
        const box = { left: x - 30, right: x + 30, top: y - 30, bottom: y + 30 };
        if (box.left < 0 || box.top < 0 || box.right > room.width || box.bottom > room.height) continue;
        if (solids.some((s) => overlaps(s, box))) continue;
        teleports.push([start, x, y]);
        break;
      }
    }
    hold(start, int(20, 60), toward);
    for (let i = start + 60; i < start + 100; i += int(8, 25)) hold(i, int(2, 20), int(1, 3));
    for (let i = start + int(15, 50); i < start + 100; i += int(20, 45)) hold(i, int(1, 20), 8);
    if (rnd() < 0.4) hold(start + int(20, 90), int(1, 10), 4);
  }
  return { keys: keys.map((k) => k.toString(16)).join(''), teleports };
}

/** Add hooks to the minified export. The names were matched by hand against the GML source. */
function patch(js: string): string {
  const replace = (from: string, to: string) => {
    if (js.split(from).length !== 2) throw new Error(`Expected exactly one match for ${from}`);
    js = js.replace(from, () => to);
  };
  replace('_g4:[7,_h4,8,_i4,13,_j4]', '_g4:[]'); // oPlayer's collisions
  replace('_g4:[0,_L4]', '_g4:[]'); // oLevelChange's collision
  replace('function _n4(', 'function _n4(a,b){if(_L7.__7()==0)_08(__run.roomIndex)}function __n4('); // title screen
  replace('function _u7(', 'function _u7(k){return __run.held(k,__run.step)}function __u7('); // keyboard_check
  replace('function _z7(', 'function _z7(k){return __run.held(k,__run.step-1)&&!__run.held(k,__run.step)}function __z7(');
  replace('function _a7(', 'function _a7(s){__run.sounds.push(s)}function __a7('); // audio_play_sound
  replace('function _a4(', 'function _a4(a,b){__run.before(a);__a4(a,b);__run.after(a)}function __a4('); // Step
  return js;
}

const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const patched = patch(readFileSync(join(root, 'ld43/html5game/LD43.js'), 'utf8'));
const browser = await chromium.launch({ channel: 'chrome' });

async function record({ name, room, roomIndex, seed }: (typeof RUNS)[number]) {
  const script = makeScript(room, seed);
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  page.on('pageerror', (e) => console.error(`${name}: ${e.message}`));
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    try {
      const body = path.endsWith('/LD43.js') ? patched : readFileSync(join(root, path));
      return route.fulfill({ body, contentType: types[extname(path)] ?? 'application/octet-stream' });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });

  await page.addInitScript(
    ({ script, roomIndex, steps }) => {
      const w = window as any;
      const bits: Record<number, number> = { 65: 1, 68: 2, 83: 4, 32: 8 };
      const camera = () => {
        const c = w._PX1._wW1(w._ea._lC1(0)._6Z1);
        return [c._5X1(), c._7X1()];
      };
      const run = (w.__run = {
        roomIndex,
        step: 0,
        sounds: [] as number[],
        rows: [] as unknown[][],
        held: (key: number, step: number) => Number((parseInt(script.keys[step] ?? '0', 16) & bits[key]!) !== 0),
        before(p: any) {
          // The camera moves after the step, so it belongs to the previous row.
          if (run.step > 0 && run.step <= steps) run.rows[run.step - 1]!.push(...camera());
          run.sounds = [];
          const teleport = script.teleports.find((t) => t[0] === run.step);
          if (!teleport) return;
          p._Ig(teleport[1], teleport[2]);
          p._x8 = p.x; // xprevious, yprevious
          p._F7 = p.y;
          p._V6 = p._Y6 = p._97 = 0; // xspd, yspd, state
        },
        after(p: any) {
          // x, y, xspd, yspd, state, image_xscale, sprite_index, image_index, sounds
          if (run.step < steps)
            run.rows.push([p.x, p.y, p._V6, p._Y6, p._97, p._87, p._oV, p._qG, run.sounds.join('')]);
          run.step++;
        },
      });
    },
    { script, roomIndex, steps: STEPS },
  );
  await page.goto('http://original.test/ld43/index.html');
  await page.waitForFunction((steps) => (window as any).__run.step > steps, STEPS, { timeout: 50_000 });
  const rows: unknown[][] = await page.evaluate(() => (window as any).__run.rows);
  const grabs = rows.filter((r, i) => r[4] === 1 && rows[i - 1]?.[4] !== 1).length;
  writeFileSync(
    join(root, `test/fixtures/player-${name}.json`),
    `{"room":"${room}","keys":"${script.keys}",\n"teleports":${JSON.stringify(script.teleports)},\n"rows":[\n` +
      rows.map((r) => JSON.stringify(r)).join(',\n') +
      '\n]}\n',
  );
  console.log(`${name}: ${rows.length} steps, ${grabs} ledge grabs`);
}

try {
  await Promise.all(RUNS.map(record));
} finally {
  await browser.close();
}
