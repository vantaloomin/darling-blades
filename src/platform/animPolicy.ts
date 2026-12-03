/**
 * Animation-level policy (SaveData.settings.animations) — the pure decision
 * table mapping the setting to (a) FX capability caps and (b) the scene
 * tween time-scale. Headless like the rest of src/platform; the consumers
 * are src/ui/fx/FXSupport.ts (intersects these caps with the quality tier's
 * FxPolicy row) and src/ui/SceneBackdrop.ts (applies the tween time-scale in
 * the per-scene applyBackdrop hook).
 */

export type AnimationLevel = 'full' | 'reduced' | 'off';

/** Caps the animations setting places on the FX families (FXSupport.FxPolicy shape). */
export interface AnimFxCaps {
  iridescence: boolean;
  shine: boolean;
  packGlow: boolean;
  particleScale: number;
}

/**
 * The locked definition (wave-2 spec):
 * - 'full'    → no caps.
 * - 'reduced' → iridescence:false, packGlow:false, shine:true, particleScale:0.5.
 * - 'off'     → everything false / 0.
 */
const CAPS: Record<AnimationLevel, AnimFxCaps> = {
  full: { iridescence: true, shine: true, packGlow: true, particleScale: 1 },
  reduced: { iridescence: false, shine: true, packGlow: false, particleScale: 0.5 },
  off: { iridescence: false, shine: false, packGlow: false, particleScale: 0 },
};

export function animFxCaps(level: AnimationLevel): AnimFxCaps {
  return CAPS[level];
}

/**
 * 'off' fast-forwards tweens instead of removing them: a high timeScale means
 * every tween completes almost instantly but its onComplete/callbacks STILL
 * fire, so tween-driven game flow (pack reveals, HUD syncs) never deadlocks.
 * 'reduced' deliberately keeps 1 — it trims FX density, not motion.
 */
export const TWEEN_TIMESCALE_OFF = 20;

export function animTimeScale(level: AnimationLevel): number {
  return level === 'off' ? TWEEN_TIMESCALE_OFF : 1;
}

/**
 * An endless loop (`repeat: -1`) has no onComplete to protect, so 'off' gains
 * nothing by fast-forwarding it, and at TWEEN_TIMESCALE_OFF a yoyo pulse lands
 * on an extreme every frame: a strobe at half the display rate. This is the
 * per-tween multiplier for such a loop, so under 'off' it holds still where it
 * was authored to start. Finite tweens never use it and still fast-forward.
 * Applied by src/ui/motion.ts `addLoop` / `addLoopCounter`.
 */
export function loopTimeScale(level: AnimationLevel): number {
  return level === 'off' ? 0 : 1;
}

/**
 * A tween `delay` that is a READING hold (a banner, a revealed card, a notice)
 * must last the same real time at every level: the 'off' fast-forward is for
 * motion, not for how long words and cards stay on screen. Phaser scales a
 * tween's delay by the manager's timeScale, so pre-multiply by it. Callers
 * pass the scene's live `tweens.timeScale`.
 */
export function readingHoldDelay(ms: number, tweenTimeScale: number): number {
  return ms * Math.max(1, tweenTimeScale);
}

/** What the animations setting allows of the camera effects (they are not tweens, so the time-scale never reaches them). */
export interface CameraFxPolicy {
  shake: boolean;
  /** Camera zoom-ins (the pack spotlight push). Zooming back out is always allowed. */
  zoom: boolean;
  /** Peak opacity of a full-screen flash, 0 = no flash. */
  flashAlpha: number;
}

/**
 * - 'full'    → everything as authored.
 * - 'reduced' → no shake, a flash at 40% strength, zoom kept (it is a slow push, not a jolt).
 * - 'off'     → no shake, no flash, no zoom.
 */
const CAMERA_FX: Record<AnimationLevel, CameraFxPolicy> = {
  full: { shake: true, zoom: true, flashAlpha: 1 },
  reduced: { shake: false, zoom: true, flashAlpha: 0.4 },
  off: { shake: false, zoom: false, flashAlpha: 0 },
};

export function cameraFxPolicy(level: AnimationLevel): CameraFxPolicy {
  return CAMERA_FX[level];
}
