import { game } from '../data/index.ts';
import type { RoomData } from '../data/types.ts';
import { overlaps, type Box } from './collision.ts';
import { ENTITY_CLASSES, Gun, LevelChange, Player, Transition, type Entity } from './entities/index.ts';
import { FollowCamera } from './FollowCamera.ts';
import { NO_INPUT, type Input } from './input.ts';
import { Random } from './Random.ts';
import { instancesOf, solidsOf } from './room.ts';

export const STEPS_PER_SECOND = 60;

/** What carries over between rooms. */
export interface GameState {
  hp: number;
  maxHp: number;
  coins: number;
  gun: Gun | null;
  /** Persistent objects from the previous room. */
  carried: Entity[];
  jumpWasHeld: boolean;
}

export const newGame = (): GameState => ({
  hp: 3,
  maxHp: 3,
  coins: 0,
  gun: null,
  carried: [],
  jumpWasHeld: false,
});

export const TITLE_ROOM = 'rTitle';
const FIRST_ROOM = 'rOne';

/** Which objects react to touching which, in the order the original checks them. */
const COLLISIONS: [object: string, others: string[]][] = [
  ['oPlayer', ['oCoin', 'oPit', 'oEnemy_parent']],
  ['oGun', ['oPlayer']],
  ['oBullet', ['oCoin', 'oEnemy_parent']],
  ['oLevelChange', ['oPlayer']],
  ['oParticle', ['oSolid']],
  ['oChest', ['oPlayer']],
];

export interface WorldOptions {
  random?: Random;
  playSound?: (name: string) => void;
  /** Only create these objects (for tests). */
  only?: string[];
  /** Replaying a recording: enemies keep the health they had in the original game. */
  originalHealth?: boolean;
}

/**
 * One visit to a room. step() runs GameMaker's events in GameMaker's order; the tests compare it
 * with the original game, so changing the order of anything here is likely to break them.
 */
export class World {
  readonly roomName: string;
  readonly room: RoomData;
  readonly state: GameState;
  readonly random: Random;
  readonly playSound: (name: string) => void;
  readonly solids: readonly Box[];
  readonly camera: FollowCamera;
  /** Whether enemies keep the health they had in the original game (recording replays only). */
  readonly originalHealth: boolean;
  player: Player | null = null;
  input: Input = NO_INPUT;
  jumpReleased = false;
  /** Set when the room is over: replace this World with next(). */
  exit: { room: string; newGame: boolean } | null = null;
  /** Set once a transition has started. The player takes no more damage while it runs. */
  transitionStarted = false;
  private readonly options: WorldOptions;

  /** Sorted by depth, front first. New instances wait at the end until settle(). */
  entities: Entity[] = [];
  private settled = 0;
  /** In creation order; collisions are checked in this order. */
  private created: Entity[] = [];
  private phase = 1;

  constructor(roomName: string, state: GameState, options: WorldOptions = {}) {
    this.roomName = roomName;
    this.options = options;
    this.originalHealth = options.originalHealth ?? false;
    this.room = game.rooms[roomName]!;
    this.state = state;
    this.random = options.random ?? new Random();
    this.playSound = options.playSound ?? (() => {});
    this.solids = solidsOf(this.room);
    this.camera = new FollowCamera(this.room);

    const fresh: Entity[] = [];
    for (const { object, layer, x, y, scaleX, scaleY, target, order } of this.placedEntities(options.only)) {
      const placedId = `${roomName}#${order}`;
      if (state.carried.some((e) => e.placedId === placedId)) continue;
      const entity = this.add(object, x, y, layer);
      entity.placedId = placedId;
      entity.scaleX = scaleX;
      entity.scaleY = scaleY;
      if (entity instanceof Player) this.player = entity;
      if (entity instanceof Gun) state.gun = entity;
      if (entity instanceof LevelChange) entity.target = target!;
      fresh.push(entity);
    }
    for (const entity of fresh) entity.onCreate();
    // Like GameMaker, insert persistent objects before the new ones are sorted. That decides who goes
    // first at the same depth.
    for (const entity of state.carried) {
      entity.world = this;
      this.insertByDepth(entity);
      this.created.push(entity);
    }
    state.carried = [];
    this.settle();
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

  /** How far the transition's black bars are closed, from 0 to 1. */
  get barsClosed(): number {
    const active = this.entities.filter((e) => e instanceof Transition).filter((t) => t.mode !== 'off');
    return Math.max(0, ...active.map((t) => t.closed));
  }

  /** Port of the SlideTransition script. */
  startTransition(mode: 'goto' | 'restart', target?: string) {
    this.transitionStarted = true;
    for (const entity of this.entities) if (entity instanceof Transition) entity.start(mode, target);
  }

  /** room_goto(): ends this room at once. */
  goTo(room: string) {
    this.exit ??= { room, newGame: false };
  }

  /** game_restart() */
  restartGame() {
    this.exit ??= { room: TITLE_ROOM, newGame: true };
  }

  /** The world to continue in after an exit. */
  next(): World {
    const { room, newGame: reset } = this.exit!;
    const state = reset ? { ...newGame(), jumpWasHeld: this.state.jumpWasHeld } : this.state;
    // GameMaker carries persistent objects over in reverse order.
    if (!reset) state.carried = this.entities.filter((e) => !e.dead && game.objects[e.object]!.persistent).reverse();
    return new World(room, state, this.options);
  }

  /** place_empty(): whether nothing at all would touch the entity at (x, y). */
  isFree(entity: Entity, x: number, y: number): boolean {
    return !entity.hitsSolid(x, y) && !this.entities.some((other) => entity.touches(other, x, y));
  }

  step(input: Input) {
    this.input = input;
    this.jumpReleased = this.state.jumpWasHeld && !input.jump;
    const jumpPressed = input.jump && !this.state.jumpWasHeld;
    this.state.jumpWasHeld = input.jump;

    this.animate();
    this.each((e) => e.onBeginStep());
    this.runAlarms();
    if (this.exit) return;
    if (input.restartPressed && this.player) this.startTransition('restart');
    if (jumpPressed && this.roomName === TITLE_ROOM) this.goTo(FIRST_ROOM);
    this.each((e) => e.onStep());
    if (this.exit) return;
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

  /** Run an event on every live instance, including those created while it runs, until the room ends. */
  private each(event: (entity: Entity) => void) {
    for (let i = 0; i < this.entities.length && !this.exit; i++) {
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
      if (entity.bornInPhase > phase) return;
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
    for (const entity of added) this.insertByDepth(entity);
    this.settled = this.entities.length;
  }

  private insertByDepth(entity: Entity) {
    const index = this.entities.findIndex((e) => entity.depth < e.depth);
    this.entities.splice(index < 0 ? this.entities.length : index, 0, entity);
  }
}
