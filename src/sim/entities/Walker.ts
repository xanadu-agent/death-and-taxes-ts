import { Entity } from './Entity.ts';

/** Shared by the player and zdogs: the original's move, directionMoveBounce and applyfriction scripts. */
export abstract class Walker extends Entity {
  xspd = 0;
  yspd = 0;

  /** Move by the current speed, stopping flush against solids. */
  protected move() {
    this.moveAndHit(
      () => (this.xspd = 0),
      () => (this.yspd = 0),
    );
  }

  /** Like move(), but bounce back at a quarter of the speed. */
  protected moveBouncing() {
    this.moveAndHit(
      () => (this.xspd = -(this.xspd / 4)),
      () => {
        this.yspd = -(this.yspd / 4);
        if (Math.abs(this.yspd) < 4) this.yspd = 0;
      },
    );
  }

  private moveAndHit(hitX: () => void, hitY: () => void) {
    if (this.hitsSolid(this.x + this.xspd, this.y)) {
      const direction = Math.sign(this.xspd);
      while (!this.hitsSolid(this.x + direction, this.y)) this.x += direction;
      hitX();
    }
    this.x += this.xspd;

    if (this.hitsSolid(this.x, this.y + this.yspd)) {
      const direction = Math.sign(this.yspd);
      while (!this.hitsSolid(this.x, this.y + direction)) this.y += direction;
      hitY();
    }
    this.y += this.yspd;
  }

  protected applyFriction(amount: number) {
    if (Math.abs(this.xspd) > amount) this.xspd -= amount * this.scaleX;
    else this.xspd = 0;
  }
}
