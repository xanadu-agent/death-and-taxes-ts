import type { World } from '../World.ts';
import { Entity } from './Entity.ts';

export const GREEN = 0x008000;
export const YELLOW = 0xffff00;

export class Particle extends Entity {
  override onCreate() {
    const { random } = this.world;
    this.animationSpeed = random.range(0.05, 0.2);
    this.speed = random.range(0.1, 0.2);
    this.direction = random.below(360);
    this.gravity = 0.01;
  }

  override onAnimationEnd() {
    this.destroy();
  }

  override onSolidCollision() {
    this.bounce();
    if (this.speed > 0.1) this.speed -= 0.05;
  }

  /** move_bounce_all(false): bounces off anything, not only solids. */
  private bounce() {
    const free = (x: number, y: number) => this.world.isFree(this, x, y);
    if (!free(this.x, this.y)) {
      this.x = this.xPrevious;
      this.y = this.yPrevious;
    }
    const [hspeed, vspeed] = this.velocity;
    const freeX = free(this.x + hspeed, this.y);
    const freeY = free(this.x, this.y + vspeed);
    const freeBoth = free(this.x + hspeed, this.y + vspeed);
    const corner = freeX && freeY && !freeBoth;
    if (!freeX || corner) this.setHspeed(-hspeed);
    if (!freeY || corner) this.setVspeed(-vspeed);
  }
}

/** The explosion of a shot coin or a killed enemy. */
export function burst(world: World, x: number, y: number, layer: string, tint: number) {
  for (let count = world.random.intRange(9, 15); count > 0; count--) {
    const offsetX = world.random.intRange(-8, 8);
    const offsetY = world.random.intRange(-8, 8);
    const particle = world.spawn('oParticle', x + offsetX, y + offsetY, layer);
    particle.tint = tint;
    particle.animationSpeed = 0.5;
    particle.gravity = 0.5;
    particle.speed = 2;
  }
}
