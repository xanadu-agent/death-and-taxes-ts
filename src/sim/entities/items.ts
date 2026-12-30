import { gmRound, PI } from '../collision.ts';
import { Enemy } from './enemies.ts';
import { Entity } from './Entity.ts';
import { Message } from './flow.ts';
import { burst, GREEN, YELLOW } from './Particle.ts';

/** Slow up-and-down movement of things to pick up. */
class Bob {
  private timer = 0;
  private amount = 0.25;

  step(entity: Entity) {
    this.timer++;
    entity.y += this.amount;
    if (this.timer > 30) {
      this.timer = 0;
      this.amount *= -1;
    }
  }
}

export class Coin extends Entity {
  private readonly bob = new Bob();
  private wasShot = false;

  override onStep() {
    this.bob.step(this);
  }

  shot() {
    this.wasShot = true;
    this.destroy();
    this.world.playSound('aCoin_explode');
  }

  override onDestroy() {
    if (this.wasShot) burst(this.world, this.x, this.y, 'Coins', YELLOW);
  }
}

export class Pit extends Entity {
  override onCreate() {
    this.animationSpeed = this.world.random.range(1, 1.5);
    this.alarm = 1;
  }

  /** Bubble */
  override onAlarm() {
    const { width, height } = this.spriteData!;
    const x = this.x + this.world.random.below(width * this.scaleX);
    this.world.spawn('oParticle', x, this.y - (height * this.scaleY) / 3, 'Pit').tint = GREEN;
    this.alarm = this.world.random.range(10, 20);
  }
}

export class Chest extends Entity {
  /** The coins handed in. The collision fires again on every step the player stays on the chest,
   *  and every message then shows the same tally. */
  private found: number | null = null;

  /** The end of the game: hand in the coins. */
  override onCollision() {
    this.found ??= this.world.state.coins;
    this.world.state.coins = 0;
    this.world.player!.state = 'noop';
    const { width, height } = this.world.room;
    const message = this.world.spawn('oText', width / 2, height / 2, 'Coins');
    if (message instanceof Message) message.found = this.found;
  }
}

const radians = (degrees: number) => (degrees * PI) / 180;
const nearInteger = (value: number) => (Math.abs(value - Math.round(value)) < 0.0001 ? Math.round(value) : value);

/** point_direction(): degrees counter-clockwise from the right */
function pointDirection(x1: number, y1: number, x2: number, y2: number): number {
  const x = x2 - x1;
  const y = y2 - y1;
  if (x === 0) return y > 0 ? 270 : y < 0 ? 90 : 0;
  const angle = Math.trunc(gmRound(((180 * Math.atan2(y, x)) / PI) * 1000000)) / 1000000;
  return angle <= 0 ? -angle : 360 - angle;
}

const FIRE_DELAY = 20;
const RECOIL = 3;

/** Persistent: once picked up it follows the player from room to room. */
export class Gun extends Entity {
  held = false;
  private readonly bob = new Bob();
  private fireDelay = 0;
  private recoil = 0;

  override onCollision() {
    if (this.held) return;
    this.held = true;
    this.world.playSound('aGun_pickup');
  }

  override onStep() {
    if (!this.held) this.bob.step(this);
  }

  override onBeginStep() {
    const { player, input, random } = this.world;
    if (!this.held || !player) return;
    this.x = player.x;
    this.y = player.y + 7;
    this.angle = pointDirection(this.x, this.y, input.aimX, input.aimY);

    this.fireDelay -= 1;
    this.recoil = Math.max(0, this.recoil - 1);
    if (input.fire && this.fireDelay < 0) {
      this.fireDelay = FIRE_DELAY;
      this.recoil = RECOIL;
      const bullet = this.world.spawn('oBullet', this.x, this.y, 'Bullets');
      bullet.speed = 15;
      bullet.direction = this.angle + random.range(-2, 2);
      bullet.angle = bullet.direction;
      this.world.playSound('aShot');
    }
    this.x -= nearInteger(this.recoil * Math.cos(radians(this.angle)));
    this.y -= nearInteger(-(this.recoil * Math.sin(radians(this.angle))));
    this.scaleY = this.angle > 90 && this.angle < 270 ? -1 : 1;
  }
}

export class Bullet extends Entity {
  /** The muzzle flash is over; keep the last frame. */
  override onAnimationEnd() {
    this.animationSpeed = 0;
    this.frame = 1;
  }

  override onCollision(other: Entity) {
    if (other instanceof Coin || other instanceof Enemy) other.shot();
    this.destroy();
  }

  override onPostDraw() {
    if (this.hitsSolid(this.x, this.y)) this.destroy();
  }
}
