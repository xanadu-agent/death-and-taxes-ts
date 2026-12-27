import type { Box } from '../collision.ts';
import type { World } from '../World.ts';
import type { Entity } from './Entity.ts';
import { burst, GREEN } from './Particle.ts';
import { Walker } from './Walker.ts';

/** Port of oEnemy_parent. */
export abstract class Enemy extends Walker {
  abstract hp: number;
  /** Steps left to draw the enemy red after a hit. */
  flash = 0;

  override onDraw() {
    if (this.flash > 0) this.flash--;
  }

  override onDestroy() {
    burst(this.world, this.x, this.y, 'Enemies', GREEN);
    this.world.playSound('aZombie_explode');
  }

  shot() {
    if (this.hp <= 0) {
      this.destroy();
    } else {
      this.hp--;
      this.flash = 3;
      this.x = this.xPrevious;
    }
  }
}

/** Walks back and forth, turning at walls and edges. */
export class Zombie extends Enemy {
  /** Dies from the third shot. The original took four, and the recordings replay with that. */
  hp = 2;
  private heading = 1;

  constructor(world: World, object: string, x: number, y: number, depth: number) {
    super(world, object, x, y, depth);
    if (world.options.originalHealth) this.hp = 3;
  }

  override onCreate() {
    this.heading = this.world.random.below(2) < 1 ? 1 : -1;
  }

  override onStep() {
    const { left, right, bottom } = this.box()!;
    const ahead = this.heading === 1 ? right : left - 1;
    const wall = this.hitsSolid(this.x + this.heading, this.y);
    const edge = !this.solidAt(ahead, bottom);
    const direction = this.heading;
    if (wall || edge) {
      this.heading = -direction;
      if (this.world.random.int(5) === 1) this.world.playSound('aZombie');
    }
    // As in the original, it still takes this step in the old direction.
    this.scaleX = direction;
    this.x += direction;
  }
}

const SIGHT = 128;
const JUMP_SPEED = 4;
const FRICTION = 1.5;
const GRAVITY = 0.5;
const REST = 15;

/** Sits still until the player comes near, crouches (the animation), then leaps at the player. */
export class Zdog extends Enemy {
  hp = 2;
  private jumping = false;

  override onCreate() {
    this.animationSpeed = 0;
  }

  override onStep() {
    if (this.jumping) this.stepJump();
    else this.stepIdle();
  }

  private stepIdle() {
    const { player } = this.world;
    if (!player || this.alarm > 0 || distance(this, player) >= SIGHT) return;
    this.animationSpeed = 0.5;
    if (player.x !== this.x) this.scaleX = Math.sign(player.x - this.x);
  }

  override onAnimationEnd() {
    if (this.jumping) return;
    const { player } = this.world;
    if (player) {
      this.xspd = Math.sign(player.x - this.x) * JUMP_SPEED;
      this.yspd = -Math.abs(this.xspd * 2);
    }
    this.move();
    this.jumping = true;
    this.world.playSound('aZdog');
  }

  private stepJump() {
    this.frame = this.spriteData!.frames - 1;
    if (!this.hitsSolid(this.x, this.y + 1)) {
      this.yspd += GRAVITY;
    } else {
      this.yspd = 0;
      this.applyFriction(FRICTION);
      if (this.xspd === 0) {
        this.jumping = false;
        this.alarm = REST;
        this.animationSpeed = 0;
        this.frame = 0;
      }
    }
    if (this.xspd !== 0) this.scaleX = Math.sign(this.xspd);
    this.move();
  }
}

/** distance_to_object(): between the nearest edges, counted from the last pixel inside each box. */
function distance(a: Entity, b: Entity): number {
  const gap = (p: Box, q: Box, low: 'left' | 'top', high: 'right' | 'bottom') =>
    Math.max(0, q[low] - (p[high] - 1), p[low] - (q[high] - 1));
  const p = a.box()!;
  const q = b.box()!;
  return Math.hypot(gap(p, q, 'left', 'right'), gap(p, q, 'top', 'bottom'));
}
