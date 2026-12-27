import type { SpriteData } from '../data/types.ts';

/** GameMaker's round(): halves go to the nearest even number. Collision boxes depend on it. */
export function gmRound(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction !== 0.5) return Math.round(value);
  return floor % 2 === 0 ? floor : floor + 1;
}

/** Whole-pixel box; right and bottom are exclusive. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function span(position: number, scale: number, origin: number, low: number, high: number): [number, number] {
  const start = gmRound(position + scale * (low - origin));
  const end = gmRound(start + scale * (high + 1 - low));
  return start <= end ? [start, end] : [end, start];
}

/** The collision box of a sprite drawn at (x, y), computed as GameMaker does. */
export function boxOf(sprite: SpriteData, x: number, y: number, scaleX = 1, scaleY = 1): Box {
  const { bbox, originX, originY } = sprite;
  const [left, right] = span(x, scaleX, originX, bbox.left, bbox.right);
  const [top, bottom] = span(y, scaleY, originY, bbox.top, bbox.bottom);
  return { left, top, right, bottom };
}

export const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export const contains = (box: Box, x: number, y: number): boolean =>
  x >= box.left && x < box.right && y >= box.top && y < box.bottom;
