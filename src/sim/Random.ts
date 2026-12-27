/**
 * GameMaker's random functions on top of any source of numbers in [0, 1).
 *
 * Some of them take a second number and ignore it, as the original runtime does. That keeps the
 * port in step with the original when tests feed both the same numbers.
 */
export class Random {
  private readonly next: () => number;

  constructor(next: () => number = Math.random) {
    this.next = next;
  }

  /** random(high) */
  below(high: number): number {
    return this.next() * high;
  }

  /** random_range(low, high) */
  range(low: number, high: number): number {
    const value = low + this.next() * (high - low);
    this.next();
    return value;
  }

  /** irandom(high): a whole number from 0 up to and including high */
  int(high: number): number {
    const value = Math.trunc(this.next() * (high + 1));
    this.next();
    return value;
  }

  /** irandom_range(low, high), both inclusive */
  intRange(low: number, high: number): number {
    return Math.trunc(low + this.below(high - low + 1));
  }
}
