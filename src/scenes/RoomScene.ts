import Phaser from 'phaser';
import { game } from '../data/index.ts';
import type { LayerData } from '../data/types.ts';
import { Enemy, Message, type Entity } from '../sim/entities/index.ts';
import { WHITE } from '../sim/entities/Entity.ts';
import type { Input } from '../sim/input.ts';
import { newGame, STEPS_PER_SECOND, TITLE_ROOM, World } from '../sim/World.ts';
import { HudScene } from './HudScene.ts';

const STEP_MS = 1000 / STEPS_PER_SECOND;
/** After a long pause (e.g. a hidden tab), skip time instead of catching up. */
const MAX_STEPS_PER_FRAME = 5;
/** Read by the development server only. */
const DEV_PARAMS = new URLSearchParams(location.search);
const FLASH_TINT = 0xfa7878;

const MESSAGE_BORDER = 10;

interface RoomSceneData {
  world?: World;
}

/**
 * Runs a World and draws it.
 *
 * Keys: A/D move, space jumps, S lets go of a ledge, the mouse aims and fires,
 * R restarts the game.
 * With the development server only: 1-5 start a new game in that room, H shows collision boxes and
 * invisible objects, `?room=rTwo` opens a room directly, and `&boxes` starts with the boxes shown.
 */
export class RoomScene extends Phaser.Scene {
  world!: World;
  private messages: Phaser.GameObjects.Container | null = null;
  private restartPressed = false;
  private anyKeyPressed = false;
  private readonly images = new Map<Entity, Phaser.GameObjects.Image>();
  private boxes!: Phaser.GameObjects.Graphics;
  private keys!: Record<'left' | 'right' | 'down' | 'jump', Phaser.Input.Keyboard.Key>;
  private elapsed = 0;

  constructor() {
    super('room');
  }

  init(data: RoomSceneData) {
    this.world = data.world ?? this.newWorld((import.meta.env.DEV && DEV_PARAMS.get('room')) || TITLE_ROOM);
  }

  preload() {
    for (const [name, s] of Object.entries(game.sprites)) {
      this.load.spritesheet(name, `assets/sprites/${name}.png`, { frameWidth: s.width, frameHeight: s.height });
    }
    for (const name of game.fonts) {
      this.load.bitmapFont(name, `assets/fonts/${name}.png`, `assets/fonts/${name}.xml`);
    }
    for (const name of Object.keys(game.sounds)) {
      this.load.audio(name, [`assets/sounds/${name}.ogg`, `assets/sounds/${name}.mp3`]);
    }
  }

  create() {
    this.elapsed = 0;
    this.images.clear(); // the previous room's images were destroyed with the scene
    this.messages = null;
    this.restartPressed = this.anyKeyPressed = false;

    const { room } = this.world;
    for (const layer of room.layers) this.addLayer(layer);
    this.boxes = this.add.graphics().setDepth(1);
    this.boxes.setVisible(import.meta.env.DEV && DEV_PARAMS.has('boxes'));

    // Zoom around the top left corner, so scrollX and scrollY are the view's position.
    this.cameras.main.setOrigin(0, 0).setZoom(this.scale.width / room.view.width);

    const keyboard = this.input.keyboard!;
    this.keys = keyboard.addKeys({ left: 'A', right: 'D', down: 'S', jump: 'SPACE' }) as typeof this.keys;
    keyboard.on('keydown', (event: KeyboardEvent) => {
      if (event.repeat) return;
      this.anyKeyPressed = true;
      if (event.code === 'KeyR') this.restartPressed = true;
    });
    if (import.meta.env.DEV) {
      keyboard.on('keydown-H', () => this.boxes.setVisible(!this.boxes.visible));
      ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'].forEach((key, i) => {
        keyboard.on(`keydown-${key}`, () => this.enter(this.newWorld(game.roomOrder[i]!)));
      });
    }

    if (!this.sound.get('aMusic')) this.sound.add('aMusic', { loop: true, volume: game.sounds['aMusic']!.volume }).play();
    if (!this.scene.isActive(HudScene.KEY)) this.scene.launch(HudScene.KEY);
    this.draw();
  }

  private newWorld(room: string): World {
    return new World(room in game.rooms ? room : TITLE_ROOM, newGame(), {
      playSound: (name) => this.sound.play(name, { volume: game.sounds[name]!.volume }),
    });
  }

  private enter(world: World) {
    this.scene.restart({ world } satisfies RoomSceneData);
  }

  override update(_time: number, delta: number) {
    // Fixed steps, so the game runs at the same speed on every monitor.
    this.elapsed = Math.min(this.elapsed + delta, STEP_MS * MAX_STEPS_PER_FRAME);
    while (this.elapsed >= STEP_MS) {
      this.elapsed -= STEP_MS;
      this.world.step(this.readInput());
      this.restartPressed = this.anyKeyPressed = false;
      if (this.world.exit) {
        this.enter(this.world.next());
        return;
      }
    }
    this.draw();
  }

  private readInput(): Input {
    const { left, right, down, jump } = this.keys;
    const pointer = this.input.activePointer;
    const zoom = this.cameras.main.zoom;
    return {
      left: left.isDown,
      right: right.isDown,
      down: down.isDown,
      jump: jump.isDown,
      fire: pointer.leftButtonDown(),
      aimX: this.world.camera.x + pointer.x / zoom,
      aimY: this.world.camera.y + pointer.y / zoom,
      restartPressed: this.restartPressed,
      anyKeyPressed: this.anyKeyPressed,
    };
  }

  private draw() {
    this.cameras.main.setScroll(this.world.camera.x, this.world.camera.y);

    const alive = new Set(this.world.entities);
    for (const [entity, image] of this.images) {
      if (alive.has(entity)) continue;
      image.destroy();
      this.images.delete(entity);
    }
    for (const entity of alive) this.drawEntity(entity);
    this.drawMessages();
    if (this.boxes.visible) this.drawBoxes();
  }

  private drawEntity(entity: Entity) {
    const { sprite, spriteData } = entity;
    if (!sprite || !spriteData || !game.objects[entity.object]!.visible) return;

    let image = this.images.get(entity);
    if (!image) {
      // GameMaker draws lower depths in front; Phaser draws higher depths in front.
      image = this.add.image(0, 0, sprite).setDepth(-entity.depth);
      this.images.set(entity, image);
    }
    const tint = entity instanceof Enemy && entity.flash > 0 ? FLASH_TINT : entity.tint;
    image
      .setTexture(sprite, Math.floor(entity.frame) % spriteData.frames)
      .setOrigin(spriteData.originX / spriteData.width, spriteData.originY / spriteData.height)
      .setPosition(entity.x, entity.y)
      .setScale(entity.scaleX, entity.scaleY)
      .setAngle(-entity.angle) // GameMaker turns counter-clockwise
      .setTint(tint);
    if (tint === WHITE) image.clearTint();
  }

  /** The original can stack several messages on top of each other, which only darkens the box. */
  private drawMessages() {
    const messages = this.world.entities.filter((e) => e instanceof Message);
    if (messages.length === (this.messages?.length ?? 0) / 2) return;
    this.messages?.destroy();
    this.messages = this.add.container(0, 0).setDepth(-messages[0]!.depth);
    for (const { x, y, text } of messages) {
      const label = this.add.bitmapText(x, 0, 'fScore', text.trimEnd()).setOrigin(0.5, 0).setCenterAlign();
      label.setY(y - label.height - MESSAGE_BORDER);
      const box = this.add.graphics().fillStyle(0x000000, 0.5);
      const width = label.width + 2 * MESSAGE_BORDER;
      const height = label.height + 2 * MESSAGE_BORDER;
      box.fillRoundedRect(x - width / 2, y - height, width, height, 7.5);
      this.messages.add([box, label]);
    }
  }

  private drawBoxes() {
    this.boxes.clear().lineStyle(1, 0xff0000);
    for (const { left, top, right, bottom } of this.world.solids) {
      this.boxes.strokeRect(left, top, right - left, bottom - top);
    }
    this.boxes.lineStyle(1, 0xffff00);
    for (const entity of this.world.entities) {
      const box = entity.box();
      if (box) this.boxes.strokeRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    }
  }

  private addLayer(layer: LayerData) {
    if (layer.type === 'background') {
      this.cameras.main.setBackgroundColor(layer.color);
    } else if (layer.type === 'tiles') {
      const { image, tileWidth, tileHeight } = game.tilesets[layer.tileset]!;
      const rows = Array.from({ length: layer.rows }, (_, y) =>
        // Tile 0 is GameMaker's empty tile; Phaser uses -1.
        layer.tiles.slice(y * layer.columns, (y + 1) * layer.columns).map((t) => t || -1),
      );
      const map = this.make.tilemap({ data: rows, tileWidth, tileHeight });
      map.createLayer(0, map.addTilesetImage(image)!, 0, 0)!.setDepth(-layer.depth);
    }
  }
}
