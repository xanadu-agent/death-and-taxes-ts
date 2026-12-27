import { game } from '../data/index.ts';
import { boxOf, contains, overlaps, type Box } from './collision.ts';

export interface PlayerInput {
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
}

export type PlayerState = 'moving' | 'ledgegrab';

const MAX_SPEED = 4;
const ACCELERATION = 1;
const GRAVITY = 0.5;
const JUMP_SPEED = -9;
const GRAB_WIDTH = 20;
export const STEPS_PER_SECOND = 60;

/**
 * Port of oPlayer. Speeds are in pixels per step, at 60 steps per second.
 *
 * The collision box follows the current sprite, as in GameMaker, so the order of sprite changes
 * and collision checks in step() matters. test/player.test.ts compares it with the original game.
 */
export class Player {
  x: number;
  y: number;
  xspd = 0;
  yspd = 0;
  state: PlayerState = 'moving';
  sprite = 'sPlayer_idle';
  /** Fractional animation frame, like image_index. Can exceed the sprite's frames; wrap when drawing. */
  frame = 0;
  /** 1 facing right, -1 facing left. */
  facing = 1;

  private yPrevious: number;
  private jumpWasHeld = false;
  private readonly solids: readonly Box[];
  private readonly playSound: (name: string) => void;

  constructor(x: number, y: number, solids: readonly Box[], playSound: (name: string) => void = () => {}) {
    this.x = x;
    this.y = this.yPrevious = y;
    this.solids = solids;
    this.playSound = playSound;
  }

  step(input: PlayerInput) {
    this.yPrevious = this.y;
    this.animate();

    const jumpReleased = this.jumpWasHeld && !input.jump;
    this.jumpWasHeld = input.jump;

    if (this.state === 'moving') this.stepMoving(input, jumpReleased);
    else this.stepLedgeGrab(input);
  }

  private stepMoving(input: PlayerInput, jumpReleased: boolean) {
    this.sprite = this.xspd === 0 ? 'sPlayer_idle' : 'sPlayer_walk';

    if (!this.hitsSolid(this.x, this.y + 1)) {
      this.yspd += GRAVITY;
      this.sprite = 'sPlayer_jump';
      this.frame = this.yspd > 0 ? 1 : 0;
      // Letting go of jump early makes the jump lower.
      if (jumpReleased && this.yspd < -6) this.yspd = -3;
    } else {
      this.yspd = 0;
      if (input.jump) {
        this.yspd = JUMP_SPEED;
        this.playSound('aJump');
      }
    }

    if (this.xspd !== 0) this.facing = Math.sign(this.xspd);

    if (input.left || input.right) {
      this.xspd += (Number(input.right) - Number(input.left)) * ACCELERATION;
      this.xspd = Math.min(MAX_SPEED, Math.max(-MAX_SPEED, this.xspd));
    } else {
      this.applyFriction();
    }

    // Landing
    if (this.yspd > 0 && this.hitsSolid(this.x, this.y + this.yspd + 1)) this.playSound('aStep');

    this.move();
    this.tryLedgeGrab();
  }

  private stepLedgeGrab(input: PlayerInput) {
    if (input.down) this.state = 'moving';
    if (input.jump) {
      this.state = 'moving';
      this.yspd = JUMP_SPEED;
    }
  }

  /** Grab when falling past the top corner of a wall in front of the player. */
  private tryLedgeGrab() {
    const reach = () => this.x + GRAB_WIDTH * this.facing;
    const falling = this.y > this.yPrevious;
    if (!falling || this.solidAt(reach(), this.yPrevious) || !this.solidAt(reach(), this.y)) return;

    this.xspd = 0;
    this.yspd = 0;
    while (!this.hitsSolid(this.x + this.facing, this.y)) this.x += this.facing;
    while (this.solidAt(reach(), this.y - 1)) this.y -= 1;

    this.sprite = 'sPlayer_ledge_grab';
    this.state = 'ledgegrab';
    this.playSound('aStep');
  }

  /** Move by the current speed, stopping flush against solids. Port of move(). */
  private move() {
    if (this.hitsSolid(this.x + this.xspd, this.y)) {
      const direction = Math.sign(this.xspd);
      while (!this.hitsSolid(this.x + direction, this.y)) this.x += direction;
      this.xspd = 0;
    }
    this.x += this.xspd;

    if (this.hitsSolid(this.x, this.y + this.yspd)) {
      const direction = Math.sign(this.yspd);
      while (!this.hitsSolid(this.x, this.y + direction)) this.y += direction;
      this.yspd = 0;
    }
    this.y += this.yspd;
  }

  private applyFriction() {
    if (Math.abs(this.xspd) > ACCELERATION) this.xspd -= ACCELERATION * this.facing;
    else this.xspd = 0;
  }

  private animate() {
    const { fps, frames } = game.sprites[this.sprite]!;
    this.frame += fps / STEPS_PER_SECOND;
    // Like GameMaker, wrap at most once per step, even just after changing to a shorter sprite.
    if (this.frame >= frames) this.frame -= frames;
  }

  /** place_meeting(x, y, oSolid) */
  private hitsSolid(x: number, y: number): boolean {
    const box = boxOf(game.sprites[this.sprite]!, x, y, this.facing);
    return this.solids.some((solid) => overlaps(box, solid));
  }

  /** position_meeting(x, y, oSolid) */
  private solidAt(x: number, y: number): boolean {
    return this.solids.some((solid) => contains(solid, x, y));
  }
}
