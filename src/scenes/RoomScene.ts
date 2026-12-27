import Phaser from 'phaser';
import { game } from '../data/index.ts';
import type { InstanceData, LayerData } from '../data/types.ts';

const PAN_SPEED = 600; // pixels per second

/**
 * Draws a converted room exactly as placed in GameMaker. Nothing moves yet.
 *
 * Keys: 1-4 switch room, arrows pan, H shows collision boxes and invisible objects.
 * `?room=rTwo` opens a room directly, and `&boxes` starts with the boxes shown.
 */
export class RoomScene extends Phaser.Scene {
  private roomName = '';
  private boxes!: Phaser.GameObjects.Graphics;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;

  constructor() {
    super('room');
  }

  init(data: { room?: string }) {
    const requested = data.room ?? new URLSearchParams(location.search).get('room') ?? '';
    this.roomName = requested in game.rooms ? requested : game.roomOrder[0]!;
  }

  preload() {
    for (const [name, s] of Object.entries(game.sprites)) {
      this.load.spritesheet(name, `assets/sprites/${name}.png`, { frameWidth: s.width, frameHeight: s.height });
    }
  }

  create() {
    const room = game.rooms[this.roomName]!;
    this.boxes = this.add.graphics().setDepth(1);
    this.boxes.setVisible(new URLSearchParams(location.search).has('boxes'));
    for (const layer of room.layers) this.addLayer(layer);

    const camera = this.cameras.main;
    camera.setZoom(this.scale.width / room.view.width);
    camera.setBounds(0, 0, room.width, room.height);
    const followed = this.instances().find((i) => i.object === room.view.follow);
    camera.centerOn(followed?.x ?? 0, followed?.y ?? 0);

    const keyboard = this.input.keyboard!;
    this.cursors = keyboard.createCursorKeys();
    keyboard.on('keydown-H', () => this.boxes.setVisible(!this.boxes.visible));
    ['ONE', 'TWO', 'THREE', 'FOUR'].forEach((key, i) => {
      keyboard.on(`keydown-${key}`, () => this.scene.restart({ room: game.roomOrder[i] }));
    });
  }

  override update(_time: number, delta: number) {
    const step = (PAN_SPEED * delta) / 1000;
    const { left, right, up, down } = this.cursors;
    this.cameras.main.scrollX += (Number(right.isDown) - Number(left.isDown)) * step;
    this.cameras.main.scrollY += (Number(down.isDown) - Number(up.isDown)) * step;
  }

  private instances(): InstanceData[] {
    return game.rooms[this.roomName]!.layers.flatMap((l) => (l.type === 'instances' ? l.instances : []));
  }

  private addLayer(layer: LayerData) {
    // GameMaker draws lower depths in front; Phaser draws higher depths in front.
    const depth = -layer.depth;
    switch (layer.type) {
      case 'background':
        this.cameras.main.setBackgroundColor(layer.color);
        break;
      case 'tiles': {
        const { image, tileWidth, tileHeight } = game.tilesets[layer.tileset]!;
        const rows = Array.from({ length: layer.rows }, (_, y) =>
          // Tile 0 is GameMaker's empty tile; Phaser uses -1.
          layer.tiles.slice(y * layer.columns, (y + 1) * layer.columns).map((t) => t || -1),
        );
        const map = this.make.tilemap({ data: rows, tileWidth, tileHeight });
        map.createLayer(0, map.addTilesetImage(image)!, 0, 0)!.setDepth(depth);
        break;
      }
      case 'instances':
        for (const instance of layer.instances) this.addInstance(instance, depth);
        break;
    }
  }

  private addInstance({ object, x, y, scaleX, scaleY }: InstanceData, depth: number) {
    const { sprite, visible } = game.objects[object]!;
    if (!sprite) return; // controllers such as oPlayerStats
    const { originX, originY, width, height, bbox } = game.sprites[sprite]!;

    if (visible) {
      this.add
        .image(x, y, sprite, 0)
        .setOrigin(originX / width, originY / height)
        .setScale(scaleX, scaleY)
        .setDepth(depth);
    }
    this.boxes.lineStyle(1, visible ? 0xffff00 : 0xff0000).strokeRect(
      x + (bbox.left - originX) * scaleX,
      y + (bbox.top - originY) * scaleY,
      (bbox.right + 1 - bbox.left) * scaleX,
      (bbox.bottom + 1 - bbox.top) * scaleY,
    );
  }
}
