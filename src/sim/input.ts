/** What the player does in one step. */
export interface Input {
  left: boolean;
  right: boolean;
  down: boolean;
  jump: boolean;
  fire: boolean;
  /** Mouse position in the room. */
  aimX: number;
  aimY: number;
  /** The restart key went down in this step. */
  restartPressed: boolean;
  /** Any key went down in this step. */
  anyKeyPressed: boolean;
}

export const NO_INPUT: Input = {
  left: false,
  right: false,
  down: false,
  jump: false,
  fire: false,
  aimX: 0,
  aimY: 0,
  restartPressed: false,
  anyKeyPressed: false,
};
