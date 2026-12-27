import json from './game.json' with { type: 'json' };
import type { GameData } from './types.ts';

export const game = json as unknown as GameData;
