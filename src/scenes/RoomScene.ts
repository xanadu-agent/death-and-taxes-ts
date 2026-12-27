import Phaser from 'phaser';
import { game } from '../data/index.ts';
import type { InstanceData, LayerData } from '../data/types.ts';
import { FollowCamera } from '../sim/FollowCamera.ts';
import { Player, STEPS_PER_SECOND } from '../sim/Player.ts';
import { instancesOf, solidsOf } from '../sim/room.ts';

const STEP_MS = 1000 / STEPS_PER_SECOND;
/** After a long pause (e.g. a hidden tab), skip time instead of catching up. */
const MAX_STEPS_PER_FRAME = 5;

/**
 * Draws a room and runs the player in it. Everything else stands still for now.
 *
 * Keys: A/D move, space jumps, S lets go of a ledge.
 * For development: 1-4 switch room, H shows collision boxes and invisible objects,
 * `?room=rTwo` opens a room directly, and `&boxes` starts with the boxes shown.
 */
export class RoomScene extends Phaser.Scene {
  private roomName = '';
  private boxes!: Phaser.GameObjects.Graphics;
  private keys!: Record<'left' | 'right' | 'down' | 'jump', Phaser.Input.Keyboard.Key>;
  private player: Player | null = null;
  private playerImage: Phaser.GameObjects.Image | null = null;
  private view!: FollowCamera;
  private elapsed = 0;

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
    for (const name of Object.keys(game.sounds)) {
      this.load.audio(name, [`assets/sounds/${name}.ogg`, `assets/sounds/${name}.mp3`]);
    }
  }

  create() {
    const room = game.rooms[this.roomName]!;
    this.playerImage = null;
    this.boxes = this.add.graphics().setDepth(1);
    this.boxes.setVisible(new URLSearchParams(location.search).has('boxes'));
    for (const layer of room.layers) this.addLayer(layer);

    this.elapsed = 0;
    this.view = new FollowCamera(room);
    const start = instancesOf(room, 'oPlayer')[0];
    this.player = start
      ? new Player(start.x, start.y, solidsOf(room), (name) =>
          this.sound.play(name, { volume: game.sounds[name]!.volume }),
        )
      : null;
    if (this.player) this.view.step(this.player.x, this.player.y);

    // Zoom around the top left corner, so scrollX and scrollY are the view's position.
    this.cameras.main.setOrigin(0, 0).setZoom(this.scale.width / room.view.width);

    const keyboard = this.input.keyboard!;
    this.keys = keyboard.addKeys({ left: 'A', right: 'D', down: 'S', jump: 'SPACE' }) as typeof this.keys;
    keyboard.on('keydown-H', () => this.boxes.setVisible(!this.boxes.visible));
    ['ONE', 'TWO', 'THREE', 'FOUR'].forEach((key, i) => {
      keyboard.on(`keydown-${key}`, () => this.scene.restart({ room: game.roomOrder[i] }));
    });
  }

  override update(_time: number, delta: number) {
    // Fixed steps, so the game runs at the same speed on every monitor.
    this.elapsed = Math.min(this.elapsed + delta, STEP_MS * MAX_STEPS_PER_FRAME);
    while (this.elapsed >= STEP_MS) {
      this.elapsed -= STEP_MS;
      this.step();
    }
    this.draw();
  }

  private step() {
    if (!this.player) return;
    const { left, right, down, jump } = this.keys;
    this.player.step({ left: left.isDown, right: right.isDown, down: down.isDown, jump: jump.isDown });
    this.view.step(this.player.x, this.player.y);
  }

  private draw() {
    this.cameras.main.setScroll(this.view.x, this.view.y);
    if (!this.player || !this.playerImage) return;
    const { x, y, sprite, frame, facing } = this.player;
    const { frames, originX, originY, width, height } = game.sprites[sprite]!;
    this.playerImage
      .setTexture(sprite, Math.floor(frame) % frames)
      .setOrigin(originX / width, originY / height)
      .setPosition(x, y)
      .setScale(facing, 1);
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
      const image = this.add
        .image(x, y, sprite, 0)
        .setOrigin(originX / width, originY / height)
        .setScale(scaleX, scaleY)
        .setDepth(depth);
      if (object === 'oPlayer') {
        this.playerImage = image;
        return; // moves, so it has no fixed box
      }
    }
    this.boxes.lineStyle(1, visible ? 0xffff00 : 0xff0000).strokeRect(
      x + (bbox.left - originX) * scaleX,
      y + (bbox.top - originY) * scaleY,
      (bbox.right + 1 - bbox.left) * scaleX,
      (bbox.bottom + 1 - bbox.top) * scaleY,
    );
  }
}
