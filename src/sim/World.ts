import { game } from '../data/index.ts';
import type { RoomData } from '../data/types.ts';
import { overlaps, type Box } from './collision.ts';
import { ENTITY_CLASSES, Gun, Player, type Entity } from './entities/index.ts';
import { FollowCamera } from './FollowCamera.ts';
import { Random } from './Random.ts';
import { instancesOf, solidsOf } from './room.ts';

export const STEPS_PER_SECOND = 60;

export interface Input {
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
  fire: boolean;
  /** Mouse position in the room. */
  aimX: number;
  aimY: number;
}

export const NO_INPUT: Input = { left: false, right: false, down: false, jump: false, fire: false, aimX: 0, aimY: 0 };

/** What carries over between rooms. */
export interface GameState {
  hp: number;
  maxHp: number;
  coins: number;
  gun: Gun | null;
  jumpWasHeld: boolean;
}

export const newGame = (): GameState => ({ hp: 3, maxHp: 3, coins: 0, gun: null, jumpWasHeld: false });

/** Which objects react to touching which, in the order the original checks them. */
const COLLISIONS: [object: string, others: string[]][] = [
  ['oPlayer', ['oCoin', 'oPit', 'oEnemy_parent']],
  ['oGun', ['oPlayer']],
  ['oBullet', ['oCoin', 'oEnemy_parent']],
  ['oParticle', ['oSolid']],
  ['oChest', ['oPlayer']],
];

export interface WorldOptions {
  random?: Random;
  playSound?: (name: string) => void;
  /** Only create these objects (for tests). */
  only?: string[];
}

/**
 * One visit to a room. step() runs GameMaker's events in GameMaker's order; the tests compare it
 * with the original game, so changing the order of anything here is likely to break them.
 */
export class World {
  readonly room: RoomData;
  readonly state: GameState;
  readonly random: Random;
  readonly playSound: (name: string) => void;
  readonly solids: readonly Box[];
  readonly camera: FollowCamera;
  player: Player | null = null;
  input: Input = NO_INPUT;
  jumpReleased = false;
  /** Set when the player has died: replace this World with a new one for the same room. */
  restartRequested = false;

  /** Sorted by depth, front first. New instances wait at the end until settle(). */
  entities: Entity[] = [];
  private settled = 0;
  /** In creation order; collisions are checked in this order. */
  private created: Entity[] = [];
  private phase = 1;

  constructor(roomName: string, state: GameState, options: WorldOptions = {}) {
    this.room = game.rooms[roomName]!;
    this.state = state;
    this.random = options.random ?? new Random();
    this.playSound = options.playSound ?? (() => {});
    this.solids = solidsOf(this.room);
    this.camera = new FollowCamera(this.room);

    const fresh: Entity[] = [];
    const carriedGun = state.gun;
    for (const { object, layer, x, y, scaleX, scaleY } of this.placedEntities(options.only)) {
      if (object === 'oGun' && carriedGun) continue;
      const entity = this.add(object, x, y, layer);
      entity.scaleX = scaleX;
      entity.scaleY = scaleY;
      if (entity instanceof Player) this.player = entity;
      if (entity instanceof Gun) state.gun = entity;
      fresh.push(entity);
    }
    for (const entity of fresh) entity.onCreate();
    this.settle();
    if (carriedGun) {
      carriedGun.world = this;
      this.entities.push(carriedGun);
      this.created.push(carriedGun);
      this.settle();
    }
  }

  private placedEntities(only?: string[]) {
    const layerOf = new Map(
      this.room.layers.flatMap((l) => (l.type === 'instances' ? l.instances.map((i) => [i, l.name] as const) : [])),
    );
    return instancesOf(this.room)
      .filter((i) => i.object in ENTITY_CLASSES && (!only || only.includes(i.object)))
      .map((i) => ({ ...i, layer: layerOf.get(i)! }));
  }

  /** instance_create_layer() */
  spawn(object: string, x: number, y: number, layer: string): Entity {
    const entity = this.add(object, x, y, layer);
    entity.onCreate();
    return entity;
  }

  private add(object: string, x: number, y: number, layer: string): Entity {
    const depth = this.room.layers.find((l) => l.name === layer)!.depth;
    const entity = new ENTITY_CLASSES[object]!(this, object, x, y, depth);
    entity.bornInPhase = this.phase;
    this.entities.push(entity);
    this.created.push(entity);
    return entity;
  }

  requestRestart() {
    this.restartRequested = true;
  }

  /** place_empty(): whether nothing at all would touch the entity at (x, y). */
  isFree(entity: Entity, x: number, y: number): boolean {
    return !entity.hitsSolid(x, y) && !this.entities.some((other) => entity.touches(other, x, y));
  }

  step(input: Input) {
    this.input = input;
    this.jumpReleased = this.state.jumpWasHeld && !input.jump;
    this.state.jumpWasHeld = input.jump;

    this.animate();
    this.each((e) => e.onBeginStep());
    this.runAlarms();
    if (this.restartRequested) return;
    this.each((e) => e.onStep());
    for (const entity of this.entities) entity.applyMotion();
    this.collide();
    this.settle();

    this.entities = this.entities.filter((e) => !e.dead);
    this.created = this.created.filter((e) => !e.dead);
    this.settled = this.entities.length;

    this.each((e) => e.onDraw());
    if (this.player) this.camera.step(this.player.x, this.player.y);
    this.each((e) => e.onPostDraw());
  }

  /** Run an event on every live instance, including those created while it runs. */
  private each(event: (entity: Entity) => void) {
    for (let i = 0; i < this.entities.length; i++) {
      const entity = this.entities[i]!;
      if (!entity.dead) event(entity);
    }
    this.settle();
  }

  private animate() {
    for (const entity of this.entities) {
      entity.xPrevious = entity.x;
      entity.yPrevious = entity.y;
      const sprite = entity.spriteData;
      if (sprite) entity.frame += (entity.animationSpeed * sprite.fps) / STEPS_PER_SECOND;
    }
    this.each((entity) => {
      // Wrap at most once per step, even just after changing to a shorter sprite.
      const frames = entity.spriteData?.frames;
      if (frames === undefined || entity.frame < frames) return;
      entity.frame -= frames;
      entity.onAnimationEnd();
    });
  }

  private runAlarms() {
    const phase = this.phase++;
    this.each((entity) => {
      if (entity.bornInPhase > phase || this.restartRequested) return;
      const alarm = Math.trunc(entity.alarm);
      if (alarm < 0) return;
      entity.alarm = alarm - 1;
      if (entity.alarm === 0) entity.onAlarm();
    });
  }

  private collide() {
    for (const [object, others] of COLLISIONS) {
      const phase = this.phase++;
      const takesPart = (e: Entity) => !e.dead && e.bornInPhase <= phase;
      for (const entity of this.created.filter((e) => e.is(object))) {
        if (!takesPart(entity)) continue;
        for (const name of others) {
          if (name === 'oSolid') {
            for (const solid of this.solids) {
              const box = entity.box();
              if (box && overlaps(box, solid)) entity.onSolidCollision();
            }
            continue;
          }
          for (const other of this.created.filter((e) => e.is(name))) {
            if (takesPart(other) && entity.touches(other)) entity.onCollision(other);
          }
        }
      }
    }
  }

  /** Move new instances to their place in the depth order. */
  private settle() {
    const added = this.entities.splice(this.settled);
    for (const entity of added) {
      const index = this.entities.findIndex((e) => entity.depth < e.depth);
      this.entities.splice(index < 0 ? this.entities.length : index, 0, entity);
    }
    this.settled = this.entities.length;
  }
}
