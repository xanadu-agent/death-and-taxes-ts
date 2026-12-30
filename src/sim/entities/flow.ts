import { game } from '../../data/index.ts';
import { instancesOf } from '../room.ts';
import { Entity } from './Entity.ts';
import { Player } from './Player.ts';

type Mode = 'off' | 'intro' | 'goto' | 'restart';

/** Every coin the player can pick up. The title room's coins are decoration: it has no player. */
const TOTAL = Object.values(game.rooms)
  .filter((room) => instancesOf(room, 'oPlayer').length > 0)
  .reduce((sum, room) => sum + instancesOf(room, 'oCoin').length, 0);

/**
 * Port of oTransition: black bars that close, switch room, and open again. It is persistent and every
 * room adds its own, so several run at once, in step with each other.
 */
export class Transition extends Entity {
  mode: Mode = 'intro';
  /** How far the bars are closed, from 0 to 1. */
  closed = 1;
  private target = '';

  start(mode: 'goto' | 'restart', target = this.target) {
    this.mode = mode;
    this.target = target;
  }

  override onStep() {
    if (this.mode === 'off') return;
    if (this.mode === 'intro') {
      this.closed = Math.max(0, this.closed - Math.max(this.closed / 10, 0.005));
      if (this.closed === 0) this.mode = 'off';
      return;
    }
    this.closed = Math.min(1, this.closed + Math.max((1 - this.closed) / 10, 0.005));
    if (this.closed < 1) return;
    if (this.mode === 'restart') {
      this.world.restartGame();
    } else {
      this.mode = 'intro'; // open again in the next room
      this.world.goTo(this.target);
    }
  }
}

/** Port of oLevelChange. */
export class LevelChange extends Entity {
  target = '';

  override onCollision(player: Entity) {
    if (!(player instanceof Player) || !player.hasControl) return;
    player.hasControl = false;
    this.world.startTransition('goto', this.target);
  }
}

/**
 * Port of oText, the message at the end. The source in the original repository types it out from
 * letter 0; the released HTML5 version, which this follows, starts at letter 83: the whole text.
 * The tally of the coins handed in appears underneath it at once: RoomScene draws a message only when it is new.
 */
export class Message extends Entity {
  static readonly TEXT = 'Thank you for finding the lost coins!\nPut them in the chest and be on your way!\n';
  letters = 83;
  /** The coins handed in at the chest. */
  found = 0;

  override onStep() {
    this.letters += 0.25;
    if (this.letters >= Message.TEXT.length && this.world.input.anyKeyPressed) this.world.restartGame();
  }

  get text(): string {
    const tally = this.letters >= Message.TEXT.length ? `You found ${this.found} of ${TOTAL} coins!` : '';
    return Message.TEXT.slice(0, Math.floor(this.letters)) + tally;
  }
}
