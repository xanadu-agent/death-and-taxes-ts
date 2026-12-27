import { game } from '../data/index.ts';
import type { InstanceData, RoomData } from '../data/types.ts';
import { boxOf, type Box } from './collision.ts';

export const instancesOf = (room: RoomData, object?: string): InstanceData[] =>
  room.layers
    .flatMap((l) => (l.type === 'instances' ? l.instances : []))
    .filter((i) => !object || i.object === object);

export const solidsOf = (room: RoomData): Box[] =>
  instancesOf(room, 'oSolid').map((i) => boxOf(game.sprites['sSolid']!, i.x, i.y, i.scaleX, i.scaleY));
