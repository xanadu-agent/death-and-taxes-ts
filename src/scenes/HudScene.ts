import Phaser from 'phaser';
import { game } from '../data/index.ts';
import { TITLE_ROOM } from '../sim/World.ts';
import type { RoomScene } from './RoomScene.ts';

// The original draws its GUI at the size of the title room's view, scaled up to the screen.
const WIDTH = 480;
const HEIGHT = 270;
const RED = 0xff0000;
const WHITE = 0xffffff;
const BLACK = 0x000000;

type Label = [shadow: Phaser.GameObjects.BitmapText, text: Phaser.GameObjects.BitmapText];

/** Title text, hearts, coins and the transition's black bars, on top of RoomScene. */
export class HudScene extends Phaser.Scene {
  static readonly KEY = 'hud';
  private bars!: Phaser.GameObjects.Graphics;
  private title!: Label[];
  private hearts!: Phaser.GameObjects.Image[];
  private coins!: Label;

  constructor() {
    super(HudScene.KEY);
  }

  create() {
    this.cameras.main.setOrigin(0, 0).setZoom(this.scale.width / WIDTH);
    this.bars = this.add.graphics(); // behind the hearts and coins
    this.title = [
      this.label(WIDTH / 2, HEIGHT / 4, 'fTitle', 'Death and Taxes', RED, WHITE, 0.5),
      this.label(WIDTH / 2, HEIGHT - 48, 'fStart', 'Press space to play', RED, WHITE, 0.5),
    ];
    const { originX, originY, width, height } = game.sprites['sLife']!;
    this.hearts = [1, 2, 3].map((i) =>
      this.add.image(i * 25 - 10, 15, 'sLife').setOrigin(originX / width, originY / height),
    );
    this.coins = this.label(85, 0, 'fScore', '', WHITE, BLACK, 0);
  }

  /** Text with a one pixel shadow */
  private label(x: number, y: number, font: string, text: string, color: number, shadow: number, origin: number): Label {
    const add = (offset: number, tint: number) =>
      this.add.bitmapText(x + offset, y + offset, font, text).setOrigin(origin, 0).setTint(tint);
    return [add(1, shadow), add(0, color)];
  }

  override update() {
    const { world } = this.scene.get('room') as RoomScene;
    const onTitle = world.roomName === TITLE_ROOM;
    for (const text of this.title.flat()) text.setVisible(onTitle);
    this.hearts.forEach((heart, i) => heart.setVisible(!onTitle && i < world.state.hp));
    for (const text of this.coins) text.setVisible(!onTitle).setText(`Coins: ${world.state.coins}`);

    const height = (world.barsClosed * HEIGHT) / 2;
    this.bars.clear();
    if (height > 0) this.bars.fillStyle(BLACK).fillRect(0, 0, WIDTH, height).fillRect(0, HEIGHT - height, WIDTH, height);
  }
}
