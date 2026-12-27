import { game } from '../../data/index.ts';
import type { SpriteData } from '../../data/types.ts';
import { boxOf, contains, gmRound, overlaps, PI, type Box } from '../collision.ts';
import type { World } from '../World.ts';

export const WHITE = 0xffffff;

const RADIANS = 0.0174532925; // the runtime's own constant
const truncate = (value: number) => Math.trunc(value * 1000000) / 1000000;
const snap = (value: number) => (Math.abs(value - gmRound(value)) < 0.0001 ? gmRound(value) : value);

/** A GameMaker instance: position, sprite and built-in motion. Subclasses override the event methods. */
export class Entity {
  readonly object: string;
  world: World;
  x: number;
  y: number;
  xPrevious: number;
  yPrevious: number;
  depth: number;
  sprite: string | null;
  /** Fractional animation frame (image_index). Can exceed the sprite's frames; wrap when drawing. */
  frame = 0;
  animationSpeed = 1;
  scaleX = 1;
  scaleY = 1;
  angle = 0;
  tint = WHITE;
  /** Steps until onAlarm(); -1 when off. */
  alarm = -1;
  gravity = 0;
  dead = false;
  /** Which placed instance this is, so a room doesn't create a persistent one twice. */
  placedId: string | null = null;
  /** Keeps an instance out of the event phase it was created in. */
  bornInPhase = 0;

  private hspeed = 0;
  private vspeed = 0;
  private currentSpeed = 0;
  private currentDirection = 0;

  constructor(world: World, object: string, x: number, y: number, depth: number) {
    this.world = world;
    this.object = object;
    this.x = this.xPrevious = x;
    this.y = this.yPrevious = y;
    this.depth = depth;
    this.sprite = game.objects[object]!.sprite;
  }

  // Events, in the order they run within a step
  onCreate() {}
  onAnimationEnd() {}
  onBeginStep() {}
  onAlarm() {}
  onStep() {}
  /** Called for the pairs listed in World's COLLISIONS. */
  onCollision(_other: Entity) {}
  onSolidCollision() {}
  onDraw() {}
  onPostDraw() {}
  onDestroy() {}

  destroy() {
    this.onDestroy();
    this.dead = true;
  }

  /** Whether this is the given object or a child of it. */
  is(object: string): boolean {
    for (let name: string | null = this.object; name; name = game.objects[name]!.parent) {
      if (name === object) return true;
    }
    return false;
  }

  get spriteData(): SpriteData | null {
    return this.sprite === null ? null : game.sprites[this.sprite]!;
  }

  /** The collision box, here or as if standing at (x, y). */
  box(x = this.x, y = this.y): Box | null {
    const sprite = this.spriteData;
    return sprite && boxOf(sprite, x, y, this.scaleX, this.scaleY, this.angle);
  }

  touches(other: Entity, x = this.x, y = this.y): boolean {
    if (this === other || this.dead || other.dead) return false;
    const a = this.box(x, y);
    const b = other.box();
    return a !== null && b !== null && overlaps(a, b);
  }

  /** place_meeting(x, y, oSolid) */
  hitsSolid(x: number, y: number): boolean {
    const box = this.box(x, y);
    return !this.dead && box !== null && this.world.solids.some((solid) => overlaps(box, solid));
  }

  /** position_meeting(x, y, oSolid) */
  solidAt(x: number, y: number): boolean {
    return this.world.solids.some((solid) => contains(solid, x, y));
  }

  get speed() {
    return this.currentSpeed;
  }
  set speed(value: number) {
    if (value === this.currentSpeed) return;
    this.currentSpeed = value;
    this.updateComponents();
  }

  /** In degrees, counter-clockwise from the right. */
  get direction() {
    return this.currentDirection;
  }
  set direction(value: number) {
    while (value < 0) value += 360;
    while (value > 360) value -= 360;
    this.currentDirection = value % 360;
    this.updateComponents();
  }

  get velocity(): readonly [number, number] {
    return [this.hspeed, this.vspeed];
  }

  setHspeed(value: number) {
    if (value === this.hspeed) return;
    this.hspeed = value;
    this.updatePolar();
  }

  setVspeed(value: number) {
    if (value === this.vspeed) return;
    this.vspeed = value;
    this.updatePolar();
  }

  /** Built-in motion, after the Step event. */
  applyMotion() {
    if (this.gravity !== 0) {
      this.hspeed += this.gravity * truncate(Math.cos(270 * RADIANS));
      this.vspeed -= this.gravity * truncate(Math.sin(270 * RADIANS));
      this.updatePolar();
    }
    this.x += this.hspeed;
    this.y += this.vspeed;
  }

  private updateComponents() {
    this.hspeed = snap(this.currentSpeed * truncate(Math.cos(this.currentDirection * RADIANS)));
    this.vspeed = snap(-this.currentSpeed * truncate(Math.sin(this.currentDirection * RADIANS)));
  }

  private updatePolar() {
    const { hspeed, vspeed } = this;
    let direction: number;
    if (hspeed === 0) {
      direction = vspeed > 0 ? 270 : vspeed < 0 ? 90 : 0;
    } else {
      const angle = truncate((180 * Math.atan2(vspeed, hspeed)) / PI);
      direction = angle <= 0 ? -angle : 360 - angle;
    }
    this.currentDirection = snap(direction) % 360;
    this.currentSpeed = snap(Math.sqrt(hspeed * hspeed + vspeed * vspeed));
  }
}
