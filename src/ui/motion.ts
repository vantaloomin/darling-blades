import type Phaser from 'phaser';
import { Services } from '../meta/services';
import { cameraFxPolicy, loopTimeScale, type AnimationLevel } from '../platform/animPolicy';

/**
 * The scene-side half of the animations setting for the two things the scene
 * tween time-scale (SceneBackdrop.applySceneSettings) gets wrong or never
 * reaches: endless loops and camera effects. Every `repeat: -1` tween that is
 * not already gated on the setting goes through `addLoop` / `addLoopCounter`,
 * and every camera shake / flash / zoom-in goes through the helpers below.
 */

function level(): AnimationLevel {
  return Services.save.data.settings.animations;
}

/** `scene.tweens.add` for an endless loop: under animations 'off' it holds still at its start instead of strobing. */
export function addLoop(scene: Phaser.Scene, config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
  const tween = scene.tweens.add(config);
  tween.timeScale *= loopTimeScale(level());
  return tween;
}

/** `scene.tweens.addCounter` for an endless loop; held still under 'off' like `addLoop`. */
export function addLoopCounter(scene: Phaser.Scene, config: Phaser.Types.Tweens.NumberTweenBuilderConfig): Phaser.Tweens.Tween {
  const tween = scene.tweens.addCounter(config);
  tween.timeScale *= loopTimeScale(level());
  return tween;
}

/**
 * A pulsing CUE (it asks for a tap or names a tier) whose authored start is
 * its dim end: under 'off' it rests at `lit` with no tween, because a cue
 * frozen dim reads as "nothing here". Otherwise it pulses to `lit` and back.
 */
export function pulseCueAlpha(
  scene: Phaser.Scene,
  target: { setAlpha(value: number): unknown },
  lit: number,
  duration: number,
): void {
  if (level() === 'off') {
    target.setAlpha(lit);
    return;
  }
  scene.tweens.add({ targets: target, alpha: lit, duration, yoyo: true, repeat: -1 });
}

export function cameraShake(scene: Phaser.Scene, duration: number, intensity: number): void {
  if (cameraFxPolicy(level()).shake) scene.cameras.main.shake(duration, intensity);
}

/** A full-screen colour flash, softened under 'reduced' and skipped under 'off'. */
export function cameraFlash(scene: Phaser.Scene, duration: number, red: number, green: number, blue: number): void {
  const { flashAlpha } = cameraFxPolicy(level());
  if (flashAlpha <= 0) return;
  const cam = scene.cameras.main;
  // Flash.start() takes its peak from the effect's current alpha; a running flash ignores this call anyway.
  if (!cam.flashEffect.isRunning) cam.flashEffect.alpha = flashAlpha;
  cam.flash(duration, red, green, blue);
}

/** A camera zoom-IN for emphasis; skipped under 'off'. Zoom back out with the camera's own zoomTo. */
export function cameraZoomIn(scene: Phaser.Scene, zoom: number, duration: number): void {
  if (cameraFxPolicy(level()).zoom) scene.cameras.main.zoomTo(zoom, duration);
}
