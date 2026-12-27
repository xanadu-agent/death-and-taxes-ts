/**
 * Plays scripted input in the original HTML5 export and records every object on every step.
 * test/original.test.ts replays the same input in the port and expects identical results.
 *
 *   npm run record                 (needs Google Chrome)
 *   npm run record -- --debug      also saves full snapshots, to find out what differs
 *
 * The original gets a seeded random generator, scripted keys and mouse, and runs as fast as it can.
 * The script regularly moves the player next to something interesting.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { game } from '../src/data/index.ts';
import { boxOf, overlaps } from '../src/sim/collision.ts';
import { hash, OBJECTS, ROOMS, seededRandom, type Recording } from '../test/snapshot.ts';

const STEPS = 2400;
const SEGMENT = 100;
const root = resolve(import.meta.dirname, '..');
const out = join(root, 'test/recordings');
const debug = process.argv.includes('--debug');

const RUNS: { name: string; room: string; seed: number; only?: string[] }[] = [
  // The player alone, for long undisturbed movement
  { name: 'movement-rOne', room: 'rOne', seed: 1, only: ['oPlayer'] },
  { name: 'movement-rTwo', room: 'rTwo', seed: 2, only: ['oPlayer'] },
  { name: 'movement-rEnd', room: 'rEnd', seed: 3, only: ['oPlayer'] },
  // Everything in one room, with level changes off
  { name: 'rOne-a', room: 'rOne', seed: 4 },
  { name: 'rOne-b', room: 'rOne', seed: 5 },
  { name: 'rTwo-a', room: 'rTwo', seed: 6 },
  { name: 'rTwo-b', room: 'rTwo', seed: 7 },
  { name: 'rTwo-c', room: 'rTwo', seed: 8 },
  { name: 'rTwo-d', room: 'rTwo', seed: 9 },
  { name: 'rEnd', room: 'rEnd', seed: 10 },
  // The whole game from the title screen, over and over
  { name: 'game-a', room: 'rTitle', seed: 11 },
  { name: 'game-b', room: 'rTitle', seed: 12 },
  { name: 'game-c', room: 'rTitle', seed: 13 },
];

function makeScript({ room: roomName, seed, only }: (typeof RUNS)[number]): Omit<Recording, 'hashes'> {
  const rnd = seededRandom(seed * 1000);
  const int = (low: number, high: number) => low + Math.floor(rnd() * (high - low + 1));
  const pick = <T>(list: T[]): T => list[int(0, list.length - 1)]!;
  const wholeGame = roomName === 'rTitle';
  const room = game.rooms[wholeGame ? 'rTwo' : roomName]!;
  const instances = room.layers.flatMap((l) => (l.type === 'instances' ? l.instances : []));
  const solids = instances
    .filter((i) => i.object === 'oSolid')
    .map((i) => boxOf(game.sprites['sSolid']!, i.x, i.y, i.scaleX, i.scaleY));
  const targets = instances.filter((i) => ['oZombie', 'oZdog', 'oCoin', 'oPit', 'oChest'].includes(i.object));
  const gun = instances.find((i) => i.object === 'oGun');

  const keys = new Array<number>(STEPS).fill(0);
  const fire = new Array<number>(STEPS).fill(0);
  const hold = (list: number[], from: number, length: number, key: number) => {
    for (let i = from; i < Math.min(from + length, STEPS); i++) list[i]! |= key;
  };
  const teleports: Recording['teleports'] = [];
  const aims: Recording['aims'] = [];
  const restarts: number[] = [];

  const isFree = (x: number, y: number) => {
    const box = { left: x - 28, right: x + 28, top: y - 28, bottom: y + 28 };
    const inside = box.left >= 0 && box.top >= 0 && box.right <= room.width && box.bottom <= room.height;
    return inside && !solids.some((s) => overlaps(s, box));
  };

  for (let start = 0; start < STEPS; start += SEGMENT) {
    let toward = int(1, 2); // key to walk toward the goal
    if (wholeGame && start > 0) {
      // Mostly head for the way out, sometimes via something else
      if (rnd() < 0.3) teleports.push([start, int(-40, 40), int(-40, 0), pick(['oCoin', 'oGun', 'oZombie', 'oZdog'])]);
      const [x, y, exit] = teleports.length % 2 ? [-60, 60, 'oLevelChange'] : [-60, -10, 'oChest'];
      teleports.push([start + 40, x as number, y as number, exit as string]);
      hold(keys, start + 40, 45, 2);
      if (rnd() < 0.1) restarts.push(start + int(10, 90));
    }
    for (let attempt = 0; !wholeGame && start > 0 && attempt < 1000; attempt++) {
      toward = int(1, 2);
      let x: number, y: number;
      if (gun && !only && start % 600 === SEGMENT) {
        [x, y] = [gun.x, gun.y];
      } else if (!only && rnd() < 0.7) {
        const target = pick(targets);
        x = target.x + (toward === 2 ? -1 : 1) * int(0, 110);
        y = target.y - int(0, 90);
      } else {
        const solid = pick(solids);
        x = toward === 2 ? solid.left - int(25, 60) : solid.right + int(25, 60);
        y = solid.top - int(10, 90);
      }
      if (!isFree(x, y)) continue;
      teleports.push([start, x, y]);
      break;
    }
    hold(keys, start, int(10, 60), toward);
    for (let i = start + 60; i < start + SEGMENT; i += int(8, 25)) hold(keys, i, int(2, 20), int(1, 3));
    for (let i = start + int(15, 50); i < start + SEGMENT; i += int(20, 45)) hold(keys, i, int(1, 20), 8);
    if (rnd() < 0.4) hold(keys, start + int(20, 90), int(1, 10), 4);
    if (rnd() < 0.8) hold(fire, start + int(0, 40), int(1, 90), 1);
    for (let i = start; i < start + SEGMENT; i += int(10, 40)) {
      const target = rnd() < 0.7 ? pick(targets) : { x: int(0, room.width), y: int(0, room.height) };
      aims.push([i, target.x + int(-10, 10), target.y + int(-10, 10)]);
    }
  }
  return {
    room: roomName,
    seed,
    ...(only && { only }),
    keys: keys.map((k) => k.toString(16)).join(''),
    fire: fire.join(''),
    aims,
    teleports,
    restarts,
    sameRoom: !wholeGame,
  };
}

/** Add hooks to the minified export. The names were matched by hand against the GML source. */
function patch(js: string, only: boolean, sameRoom: boolean): string {
  const replace = (from: string, to: string) => {
    if (js.split(from).length !== 2) throw new Error(`Expected exactly one match for ${from}`);
    js = js.replace(from, () => to);
  };
  if (only) replace('_g4:[7,_h4,8,_i4,13,_j4]', '_g4:[]'); // oPlayer's collisions
  if (sameRoom) replace('_d4:_K4,_f4:[],_g4:[0,_L4]', '_d4:_K4,_f4:[],_g4:[]'); // oLevelChange's collision
  replace('function _n4(', 'function _n4(a,b){if(!__run.started){__run.started=true;_08(__run.roomIndex)}else __n4(a,b)}function __n4('); // title
  replace('function _u7(', 'function _u7(k){return __run.held(k,__run.step)}function __u7('); // keyboard_check
  replace('function _z7(', 'function _z7(k){return __run.held(k,__run.step-1)&&!__run.held(k,__run.step)}function __z7(');
  replace('function _Z7(', 'function _Z7(k){return __run.pressed(k)}function __Z7('); // keyboard_check_pressed
  replace('function _h8(', 'function _h8(b){return Number(__run.script.fire[__run.step])}function __h8('); // mouse_check_button
  replace('function _PV(', 'function _PV(){return __run.aim[0]}function __PV('); // mouse_x
  replace('function _QV(', 'function _QV(){return __run.aim[1]}function __QV('); // mouse_y
  replace('function _2K(', 'function _2K(){return __run.random()}function __2K('); // source of all random functions
  replace('function _a7(', 'function _a7(s){if(s!=10)__run.sounds.push(s)}function __a7('); // audio_play_sound, except music
  replace('function _EO2(){', 'function _EO2(){if(__run.started)__run.play();else __EO2()}function __EO2(){'); // one step
  return js;
}

const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const source = readFileSync(join(root, 'ld43/html5game/LD43.js'), 'utf8');
const browser = await chromium.launch({ channel: 'chrome' });

async function record(run: (typeof RUNS)[number]) {
  const script = makeScript(run);
  const js = patch(source, run.only !== undefined, script.sameRoom);
  const page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
  page.on('pageerror', (e) => console.error(`${run.name}: ${e.message}`));
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    try {
      const body = path.endsWith('/LD43.js') ? js : readFileSync(join(root, path));
      return route.fulfill({ body, contentType: types[extname(path)] ?? 'application/octet-stream' });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });

  await page.addInitScript(`globalThis.__seededRandom = ${seededRandom.toString()};`);
  await page.addInitScript(
    ({ script, roomIndex, objects, objectIndex }) => {
      const w = window as any;
      const bits: Record<number, number> = { 65: 1, 68: 2, 83: 4, 32: 8 };
      const number = (value: number) => String(Math.round(value * 1e6) / 1e6 || 0);
      const alive = () => w._ea._pF._qk.filter((i: any) => !i._37);

      const describe = (i: any) => {
        // object, x, y, sprite, frame, xscale, yscale, angle, hspeed, vspeed, blend
        const values = [i._pI1, i.x, i.y, i._oV, i._qG, i._87, i._pV, i._o8, i._z5, i._A5, i._qV];
        if (i._pI1 === 0) values.push(i._V6, i._Y6, i._97); // xspd, yspd, state
        if (i._pI1 === 12 || i._pI1 === 14) values.push(i._f7, i._w8); // hp, flash
        if (i._pI1 === 4) values.push(i._57, i._D8); // mode, percent
        if (i._pI1 === 11) values.push(i._19); // letters
        return values.map(number).join(' ');
      };

      const run = (w.__run = {
        script,
        roomIndex,
        started: roomIndex === 0, // the title screen comes first anyway
        done: false,
        step: 0,
        aim: [0, 0],
        sounds: [] as number[],
        rows: [] as string[],
        random: w.__seededRandom(script.seed),
        held: (key: number, step: number) => Number((parseInt(script.keys[step] ?? '0', 16) & bits[key]!) !== 0),
        pressed(key: number) {
          const down = (step: number) => parseInt(script.keys[step] ?? '0', 16);
          const fresh = down(run.step) & ~down(run.step - 1);
          // Key 1 stands for any key
          return Number(key === 1 ? fresh !== 0 || script.restarts.includes(run.step) : (fresh & bits[key]!) !== 0);
        },
        play() {
          if (run.done) return;
          run.done = true;
          for (run.step = 0; run.step < script.keys.length; run.step++) {
            run.sounds = [];
            const aim = script.aims.find((a) => a[0] === run.step);
            if (aim) run.aim = [aim[1], aim[2]];
            const teleport = script.teleports.find((t) => t[0] === run.step);
            const player = alive().find((i: any) => i._pI1 === 0);
            const anchor = teleport?.[3] ? alive().find((i: any) => i._pI1 === objectIndex[teleport[3]!]) : { x: 0, y: 0 };
            if (teleport && anchor && player && player._97 < 3) {
              player._Ig(anchor.x + teleport[1], anchor.y + teleport[2]);
              player._V6 = player._Y6 = player._97 = 0;
            }

            if (script.restarts.includes(run.step)) w._Rr2[82] = 1; // the R key goes down
            w.__EO2();
            if (w.__O !== -1) {
              if (w.__O === w._6P) {
                // game_restart, as the main loop does it
                w._zO2();
                w._TH._zG2();
                w._bO2();
              } else {
                w._xO2(w.__O); // room_goto, room_restart
              }
              w._BO2(); // sort the new instances by depth, which otherwise happens early in the next step
            }

            const stats = alive().find((i: any) => i._pI1 === 1);
            const camera = w._PX1._wW1(w._ea._lC1(0)._6Z1);
            run.rows.push(
              [
                [w._ea.id, stats._f7, stats._R7, camera._5X1(), camera._7X1()].map(number).join(' '),
                run.sounds.join(' '),
                ...alive()
                  .filter((i: any) => objects.includes(i._pI1))
                  .map(describe),
              ].join('|'),
            );
          }
        },
      });
    },
    { script, 
      roomIndex: ROOMS.indexOf(run.room),
      objects: (run.only ?? Object.keys(OBJECTS)).map((o) => OBJECTS[o]!),
      objectIndex: { ...OBJECTS, oLevelChange: 5, oChest: 10 } as Record<string, number>,
    },
  );
  await page.goto('http://original.test/ld43/index.html');
  await page.waitForFunction((steps) => (window as any).__run.rows.length >= steps, STEPS, { timeout: 50_000 });
  const rows: string[] = await page.evaluate(() => (window as any).__run.rows);

  if (run.only) {
    // Leave out the sounds of objects that aren't compared; the player alone steps (0) and jumps (1).
    rows.forEach((row, i) => {
      const parts = row.split('|');
      parts[1] = parts[1]!.split(' ').filter((s) => s === '0' || s === '1').join(' ');
      rows[i] = parts.join('|');
    });
  }

  const recording: Recording = { ...script, hashes: rows.map(hash).join('') };
  const lines = Object.entries(recording).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  writeFileSync(join(out, `${run.name}.json`), `{\n${lines.join(',\n')}\n}\n`);
  if (debug) writeFileSync(join(out, 'debug', `${run.name}.json`), JSON.stringify(rows));

  // What the run covered: number of times each sound played
  const sounds = 'step jump shot coin hurt zombie kill coinshot pickup zdog'.split(' ');
  const played = rows.flatMap((r) => r.split('|')[1]!.split(' ').filter(Boolean).map(Number));
  console.log(`${run.name}: ${sounds.map((s, i) => `${s} ${played.filter((p) => p === i).length}`).join(', ')}`);
}

try {
  mkdirSync(join(out, 'debug'), { recursive: true });
  await Promise.all(RUNS.map(record));
} finally {
  await browser.close();
}
