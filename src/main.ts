import Phaser from 'phaser';
import { HudScene } from './scenes/HudScene.ts';
import { RoomScene } from './scenes/RoomScene.ts';

const phaser = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: 960,
  height: 540,
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [RoomScene, HudScene],
});

// For the browser console and automated checks
if (import.meta.env.DEV) Object.assign(window, { phaser });
