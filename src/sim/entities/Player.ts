import { NO_INPUT, type Input } from '../input.ts';
import type { Entity } from './Entity.ts';
import { WHITE } from './Entity.ts';
import { Walker } from './Walker.ts';

export type PlayerState = 'moving' | 'ledgegrab' | 'noop' | 'hurt' | 'death';

const MAX_SPEED = 4;
const ACCELERATION = 1;
const GRAVITY = 0.5;
const JUMP_SPEED = -9;
const STOMP_SPEED = -8;
const GRAB_WIDTH = 20;
const HURT_TINT = 0xc87896;
const RESTART_DELAY = 60;
const COINS_PER_HEART = 10;

/**
 * Port of oPlayer. Speeds are in pixels per step. scaleX is the direction the player faces.
 *
 * The collision box follows the current sprite, as in GameMaker, so the order of sprite changes
 * and collision checks matters.
 */
export class Player extends Walker {
  state: PlayerState = 'moving';
  /** Turned off at the level exit. The last input then stays in effect, so the player keeps running. */
  hasControl = true;
  private input: Input = NO_INPUT;
  private jumpReleased = false;

  override onStep() {
    if (this.hasControl) {
      this.input = this.world.input;
      this.jumpReleased = this.world.jumpReleased;
    }
    switch (this.state) {
      case 'moving':
        return this.stepMoving();
      case 'ledgegrab':
        return this.stepLedgeGrab();
      case 'hurt':
        return this.stepHurt();
      case 'death':
        if (this.alarm < 0) this.alarm = RESTART_DELAY;
        this.world.state.hp = this.world.state.maxHp;
        this.world.state.coins = 0;
        return;
      case 'noop':
        this.sprite = 'sPlayer_idle';
        return;
    }
  }

  override onAlarm() {
    this.world.goTo(this.world.roomName);
  }

  override onCollision(other: Entity) {
    if (other.object === 'oCoin') {
      this.world.state.coins++;
      if (this.world.state.coins % COINS_PER_HEART === 0 && this.world.state.hp < this.world.state.maxHp) {
        this.world.state.hp++;
      }
      this.world.playSound('aCoin');
      other.destroy();
    } else if (other.object === 'oPit') {
      this.takeDamage(other);
    } else {
      this.hitEnemy(other);
    }
  }

  private hitEnemy(enemy: Entity) {
    const above = this.y < enemy.y + this.yspd;
    if (!above || !(this.yspd > 0 || this.state === 'ledgegrab')) {
      this.takeDamage(enemy);
      return;
    }
    // Stomp: stand exactly on top of the enemy, then bounce off.
    if (!this.hitsSolid(this.x, this.yPrevious)) this.y = this.yPrevious;
    while (!this.touches(enemy, this.x, this.y + 1)) this.y++;
    enemy.destroy();
    this.yspd = STOMP_SPEED;
    this.world.playSound('aStep');
  }

  private takeDamage(source: Entity) {
    // No damage once the exit transition has started: an enemy still touching the player would
    // otherwise hit again on every step of the ~51-step close.
    if (this.state === 'hurt' || this.world.transitionStarted) return;
    this.state = 'hurt';
    this.world.playSound('aHurt');
    this.tint = HURT_TINT;
    this.yspd = -6;
    this.xspd = Math.sign(this.x - source.x) * 8;
    this.move();
    this.world.state.hp -= 1;
  }

  private stepMoving() {
    const { input, jumpReleased } = this;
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
        this.world.playSound('aJump');
      }
    }

    if (this.xspd !== 0) this.scaleX = Math.sign(this.xspd);

    if (input.left || input.right) {
      this.xspd += (Number(input.right) - Number(input.left)) * ACCELERATION;
      this.xspd = Math.min(MAX_SPEED, Math.max(-MAX_SPEED, this.xspd));
    } else {
      this.applyFriction(ACCELERATION);
    }

    // Landing
    if (this.yspd > 0 && this.hitsSolid(this.x, this.y + this.yspd + 1)) this.world.playSound('aStep');

    this.move();
    this.tryLedgeGrab();
  }

  /** Grab when falling past the top corner of a wall in front of the player. */
  private tryLedgeGrab() {
    const reach = () => this.x + GRAB_WIDTH * this.scaleX;
    const falling = this.y > this.yPrevious;
    if (!falling || this.solidAt(reach(), this.yPrevious) || !this.solidAt(reach(), this.y)) return;

    this.xspd = 0;
    this.yspd = 0;
    while (!this.hitsSolid(this.x + this.scaleX, this.y)) this.x += this.scaleX;
    while (this.solidAt(reach(), this.y - 1)) this.y -= 1;

    this.sprite = 'sPlayer_ledge_grab';
    this.state = 'ledgegrab';
    this.world.playSound('aStep');
  }

  private stepLedgeGrab() {
    const { input } = this;
    if (input.down) this.state = 'moving';
    if (input.jump) {
      this.state = 'moving';
      this.yspd = JUMP_SPEED;
    }
  }

  /** Thrown back until lying still, then either recover or die. */
  private stepHurt() {
    this.sprite = 'sPlayer_hurt';
    if (this.xspd !== 0) this.scaleX = Math.sign(this.xspd);
    if (!this.hitsSolid(this.x, this.y + 1)) {
      this.yspd += GRAVITY;
    } else {
      this.yspd = 0;
      this.applyFriction(ACCELERATION);
    }
    this.moveBouncing();

    if (this.world.state.hp <= 0) {
      this.state = 'death';
      this.world.state.gun?.destroy();
      this.world.state.gun = null;
    } else if (this.xspd === 0 && this.yspd === 0) {
      this.tint = WHITE;
      this.state = 'moving';
    }
  }
}
