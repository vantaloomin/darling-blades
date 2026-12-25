/**
 * The two volume levels: the effects and the music each reach the speakers at
 * their own saved level, whatever the other is set to, while the mute, the
 * Music switch and the ducking under a sting keep working on top of them.
 *
 * Headless: a fake AudioContext whose gain nodes remember what they are wired
 * to and what was scheduled on them, so a test can ask how loud a path is.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager, type SoundBus } from '../../src/audio/AudioManager';
import { MusicDirector } from '../../src/audio/music';

/** A gain param that answers for any time from the targets scheduled on it. */
class FakeParam {
  private base = 1;
  private targets: { at: number; value: number }[] = [];
  set value(v: number) {
    this.base = v;
    this.targets = [];
  }
  setTargetAtTime(value: number, at: number): void {
    this.targets.push({ at, value });
  }
  cancelScheduledValues(from: number): void {
    this.targets = this.targets.filter((t) => t.at < from);
  }
  setValueAtTime(): void {}
  linearRampToValueAtTime(): void {}
  exponentialRampToValueAtTime(): void {}
  settledAt(time: number): number {
    return this.targets.filter((t) => t.at <= time).at(-1)?.value ?? this.base;
  }
}

class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  detune = new FakeParam();
  Q = new FakeParam();
  to: FakeNode | null = null;
  connect(node: FakeNode): void {
    this.to = node;
  }
  disconnect(): void {}
  start(): void {}
  stop(): void {}
}

class FakeAudioContext {
  state = 'running';
  sampleRate = 8;
  currentTime = 0;
  destination = new FakeNode();
  createGain = (): FakeNode => new FakeNode();
  createOscillator = (): FakeNode => new FakeNode();
  createBiquadFilter = (): FakeNode => new FakeNode();
  createBufferSource = (): FakeNode => new FakeNode();
  createBuffer(): unknown {
    return { getChannelData: () => new Float32Array(8) };
  }
}

/** How loud a node's output is at the speakers at `time`. */
function loudness(node: FakeNode, time: number): number {
  let level = 1;
  for (let at: FakeNode | null = node; at; at = at.to) level *= at.gain.settledAt(time);
  return level;
}

let unlock: () => void;

beforeEach(() => {
  vi.stubGlobal('window', {
    addEventListener: (type: string, fn: () => void) => {
      if (type === 'pointerdown') unlock = fn;
    },
    removeEventListener: () => {},
  });
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => vi.unstubAllGlobals());

function player(levels: Record<SoundBus, number>, musicOn = true) {
  const audio = new AudioManager({ get: (bus) => levels[bus], set: (bus, v) => { levels[bus] = v; } });
  unlock();
  const ctx = (audio as unknown as { ctx: FakeAudioContext }).ctx;
  const pref = { on: musicOn };
  const music = new MusicDirector({ get: () => pref.on, set: (on) => { pref.on = on; } }, audio);
  music.setMood('menu');
  clearInterval((music as unknown as { timer: ReturnType<typeof setInterval> }).timer);
  return {
    audio,
    music,
    ctx,
    effects: (time = ctx.currentTime): number => loudness((audio as unknown as { buses: Record<SoundBus, FakeNode> }).buses.sfx, time),
    bed: (time = ctx.currentTime): number => loudness((music as unknown as { gain: FakeNode }).gain, time),
  };
}

describe('the effects and music levels', () => {
  it('start at their saved levels, and turning one leaves the other alone', () => {
    const levels = { sfx: 0.8, music: 0.4 };
    const p = player(levels);
    const [effects, bed] = [p.effects(), p.bed()];
    expect(effects).toBeCloseTo(0.8);

    p.audio.setVolume('music', 0.2);
    expect(p.bed()).toBeCloseTo(bed / 2);
    expect(p.effects()).toBeCloseTo(effects);

    p.audio.setVolume('sfx', 0);
    expect(p.effects()).toBe(0);
    expect(p.bed()).toBeCloseTo(bed / 2);
    expect(levels).toEqual({ sfx: 0, music: 0.2 });
  });

  it('mute silences both and brings both back where they were', () => {
    const p = player({ sfx: 0.8, music: 0.4 });
    const before = [p.effects(), p.bed()];
    p.audio.toggleMute();
    expect([p.effects(), p.bed()]).toEqual([0, 0]);
    p.audio.toggleMute();
    expect([p.effects(), p.bed()]).toEqual(before);
  });

  it('the Music switch and a level change do not undo each other', () => {
    const p = player({ sfx: 0.8, music: 0.4 });
    const bed = p.bed();
    p.music.setEnabled(false);
    p.audio.setVolume('music', 0.8);
    expect(p.bed()).toBe(0);
    p.music.setEnabled(true);
    expect(p.bed()).toBeCloseTo(bed * 2);
  });

  it('a sting ducks the music in proportion and it recovers to a level changed meanwhile', () => {
    const p = player({ sfx: 0.8, music: 0.4 });
    const bed = p.bed();
    p.music.duck(2);
    expect(p.bed(1)).toBeLessThan(bed / 2);
    expect(p.effects(1)).toBeCloseTo(0.8);
    p.ctx.currentTime = 1;
    p.audio.setVolume('music', 0.8);
    expect(p.bed(1)).toBeLessThan(bed);
    expect(p.bed(3)).toBeCloseTo(bed * 2);
  });
});
