import { describe, expect, it } from 'vitest';
import {
  animFxCaps,
  animTimeScale,
  cameraFxPolicy,
  loopTimeScale,
  readingHoldDelay,
  TWEEN_TIMESCALE_OFF,
} from '../../src/platform/animPolicy';

describe('animFxCaps', () => {
  it("'full' caps nothing", () => {
    expect(animFxCaps('full')).toEqual({
      iridescence: true,
      shine: true,
      packGlow: true,
      particleScale: 1,
    });
  });

  it("'reduced' is exactly the locked wave-2 definition", () => {
    expect(animFxCaps('reduced')).toEqual({
      iridescence: false,
      shine: true,
      packGlow: false,
      particleScale: 0.5,
    });
  });

  it("'off' disables every family and zeroes particles", () => {
    expect(animFxCaps('off')).toEqual({
      iridescence: false,
      shine: false,
      packGlow: false,
      particleScale: 0,
    });
  });
});

describe('animTimeScale', () => {
  it("'full' and 'reduced' leave tween speed at 1", () => {
    expect(animTimeScale('full')).toBe(1);
    expect(animTimeScale('reduced')).toBe(1);
  });

  it("'off' fast-forwards tweens (callbacks still fire — never removed)", () => {
    expect(animTimeScale('off')).toBe(TWEEN_TIMESCALE_OFF);
    // fast-forward, not pause/removal: must be a large positive multiplier
    expect(TWEEN_TIMESCALE_OFF).toBeGreaterThan(1);
  });
});

describe('loopTimeScale', () => {
  it("holds an endless loop still under 'off' and leaves it running otherwise", () => {
    expect(loopTimeScale('full')).toBe(1);
    expect(loopTimeScale('reduced')).toBe(1);
    // times the scene's fast-forward this is still 0: a held loop, not a 20x strobe
    expect(loopTimeScale('off') * animTimeScale('off')).toBe(0);
  });
});

describe('readingHoldDelay', () => {
  it('leaves a hold unchanged at normal speed', () => {
    expect(readingHoldDelay(1200, animTimeScale('full'))).toBe(1200);
    expect(readingHoldDelay(1200, animTimeScale('reduced'))).toBe(1200);
  });

  it("keeps a hold's real time under 'off' (Phaser divides the delay by the time-scale)", () => {
    const scale = animTimeScale('off');
    expect(readingHoldDelay(1200, scale) / scale).toBe(1200);
  });

  it('never shortens a hold during slow motion', () => {
    expect(readingHoldDelay(1200, 0.35)).toBe(1200);
  });
});

describe('cameraFxPolicy', () => {
  it("'full' allows every camera effect at full strength", () => {
    expect(cameraFxPolicy('full')).toEqual({ shake: true, zoom: true, flashAlpha: 1 });
  });

  it("'reduced' drops the shake and softens the flash", () => {
    const fx = cameraFxPolicy('reduced');
    expect(fx.shake).toBe(false);
    expect(fx.flashAlpha).toBeGreaterThan(0);
    expect(fx.flashAlpha).toBeLessThan(1);
  });

  it("'off' allows no camera effect", () => {
    expect(cameraFxPolicy('off')).toEqual({ shake: false, zoom: false, flashAlpha: 0 });
  });
});
