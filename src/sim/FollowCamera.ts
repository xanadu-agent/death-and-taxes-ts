import type { RoomData } from '../data/types.ts';

/** One axis of GameMaker's camera: keep the target `border` pixels inside the view. */
function follow(view: number, size: number, border: number, target: number, room: number): number {
  let next = view;
  if (2 * border >= size) next = target - size / 2;
  else if (target - border < view) next = target - border;
  else if (target + border > view + size) next = target + border - size;
  return Math.min(Math.max(next, 0), room - size);
}

export class FollowCamera {
  x = 0;
  y = 0;
  private readonly room: RoomData;

  constructor(room: RoomData) {
    this.room = room;
  }

  step(targetX: number, targetY: number) {
    const { view, width, height } = this.room;
    this.x = follow(this.x, view.width, view.borderX, Math.floor(targetX), width);
    this.y = follow(this.y, view.height, view.borderY, Math.floor(targetY), height);
  }
}
