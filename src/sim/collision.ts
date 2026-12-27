import type { SpriteData } from '../data/types.ts';

/** The value GameMaker's runtime uses. */
export const PI = 3.14159265;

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

/** The collision box of a sprite drawn at (x, y), computed as GameMaker does. Angle in degrees. */
export function boxOf(sprite: SpriteData, x: number, y: number, scaleX = 1, scaleY = 1, angle = 0): Box {
  const { bbox, originX, originY } = sprite;
  if (angle === 0) {
    const [left, right] = span(x, scaleX, originX, bbox.left, bbox.right);
    const [top, bottom] = span(y, scaleY, originY, bbox.top, bbox.bottom);
    return { left, top, right, bottom };
  }

  // The upright box around the rotated one
  const cos = Math.cos((angle * PI) / 180);
  const sin = Math.sin((angle * PI) / 180);
  const xs = [scaleX * (bbox.left - originX), scaleX * (bbox.right - originX + 1)] as const;
  const ys = [scaleY * (bbox.top - originY), scaleY * (bbox.bottom - originY + 1)] as const;
  const low = (factor: number, [a, b]: readonly [number, number]) => Math.min(factor * a, factor * b);
  const high = (factor: number, [a, b]: readonly [number, number]) => Math.max(factor * a, factor * b);
  return {
    left: Math.floor(x + low(cos, xs) + low(sin, ys) + 0.5),
    right: Math.floor(x + high(cos, xs) + high(sin, ys) - 0.5) + 1,
    top: Math.floor(y + low(cos, ys) - high(sin, xs) + 0.5),
    bottom: Math.floor(y + high(cos, ys) - low(sin, xs) - 0.5) + 1,
  };
}

export const overlaps = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export const contains = (box: Box, x: number, y: number): boolean =>
  x >= box.left && x < box.right && y >= box.top && y < box.bottom;
