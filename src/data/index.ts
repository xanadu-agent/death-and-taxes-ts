import json from './game.json';
import type { GameData } from './types.ts';

export const game = json as unknown as GameData;
