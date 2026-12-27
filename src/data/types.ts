/** Shapes of the JSON files written by tools/convert.ts. */

export interface SpriteData {
  width: number;
  height: number;
  originX: number;
  originY: number;
  /** Collision box in sprite pixels. As in GameMaker, right and bottom are inclusive. */
  bbox: { left: number; top: number; right: number; bottom: number };
  frames: number;
  /** Frames per second when image_speed is 1. */
  fps: number;
}

export interface ObjectData {
  sprite: string | null;
  parent: string | null;
  visible: boolean;
  persistent: boolean;
}

export interface InstanceData {
  object: string;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  /** Position in the room's instance creation order. */
  order: number;
  /** oLevelChange only: the room it leads to. */
  target?: string;
}

/** Layers keep GameMaker's depth: a lower depth is drawn in front. */
export type LayerData =
  | { type: 'instances'; name: string; depth: number; instances: InstanceData[] }
  | { type: 'tiles'; name: string; depth: number; tileset: string; columns: number; rows: number; tiles: number[] }
  | { type: 'background'; name: string; depth: number; color: number };

export interface RoomData {
  width: number;
  height: number;
  view: { width: number; height: number; follow: string | null; borderX: number; borderY: number };
  layers: LayerData[];
}

export interface TilesetData {
  image: string;
  tileWidth: number;
  tileHeight: number;
}

export interface GameData {
  roomOrder: string[];
  sprites: Record<string, SpriteData>;
  objects: Record<string, ObjectData>;
  tilesets: Record<string, TilesetData>;
  /** Names of the bitmap fonts in public/assets/fonts. */
  fonts: string[];
  sounds: Record<string, { volume: number }>;
  rooms: Record<string, RoomData>;
}
