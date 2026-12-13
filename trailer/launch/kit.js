/* Shared timeline helpers for the trailer and the shorts. Loaded after GSAP. */
window.Kit = (() => {
  const BASE = '';
  const BEAT = 0.7654; // the "duel" track: 78.39 bpm
  const BAR = BEAT * 4;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => gsap.utils.toArray(sel);

  /** Split a wordmark host into letters so they can land one by one. */
  function wordmark(host, text = 'DARLING BLADES') {
    for (const ch of text) {
      const span = document.createElement('span');
      span.className = ch === ' ' ? 'gap' : 'ch';
      span.textContent = ch === ' ' ? '' : ch;
      host.appendChild(span);
    }
  }
  /** A card face element; `glint` adds the light sweep. */
  function card(host, id, { w, x = 0, y = 0, ratio = 1.4 } = {}) {
    const el = document.createElement('div');
    el.className = 'kcard';
    el.style.cssText = `width:${w}px;height:${Math.round(w * ratio)}px;left:${x - w / 2}px;top:${y - (w * ratio) / 2}px`;
    el.innerHTML = `<img src="${BASE}assets/cards/${id}.webp" alt="" /><div class="glint"></div>`;
    host.appendChild(el);
    return el;
  }
  const flash = (tl, t, strength = 0.6) =>
    tl.fromTo('#flash', { opacity: strength }, { opacity: 0, duration: 0.4, ease: 'power2.out', immediateRender: false }, t);
  /** Wipe a line of type in from the left edge. */
  const wipe = (tl, sel, t, dur = 0.55) =>
    tl.fromTo(sel, { clipPath: 'inset(0 100% 0 0)', x: -30 }, { clipPath: 'inset(0 0% 0 0)', x: 0, duration: dur, ease: 'power3.out' }, t);
  const rise = (tl, sel, t, dur = 0.5, y = 26) =>
    tl.fromTo(sel, { y, opacity: 0 }, { y: 0, opacity: 1, duration: dur, ease: 'power3.out' }, t);
  // `x: 0` matters: the stylesheet parks the band off the left edge with a translate, and without
  // clearing it the sweep would start that far back and stop in the middle of the card.
  const glint = (tl, sel, t, dur = 0.9) =>
    tl.fromTo(sel, { x: 0, xPercent: -120 }, { x: 0, xPercent: 120, duration: dur, ease: 'power1.inOut' }, t);
  /** A game screen swings in tilted, then drifts for the rest of its shot. */
  function screenIn(tl, sel, t, len, side = 1) {
    tl.fromTo(sel, { rotationY: side * 34, rotationX: 8, y: 160, z: -300, opacity: 0 },
      { rotationY: side * 11, rotationX: 3, y: 0, z: 0, opacity: 1, duration: 0.85, ease: 'expo.out' }, t);
    tl.to(sel, { rotationY: side * 6, rotationX: 1.5, z: 60, duration: len - 0.85, ease: 'none' }, t + 0.85);
    glint(tl, `${sel} .glint`, t + 0.5, 1.1);
  }
  /** The standard feature text block: kicker, rule, title. */
  function featureText(tl, id, t) {
    rise(tl, `${id} .kicker`, t + 0.1, 0.4, 14);
    tl.fromTo(`${id} .rule`, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power2.out' }, t + 0.15);
    wipe(tl, `${id} .big`, t + 0.2);
  }
  return { BASE, BEAT, BAR, $, $$, wordmark, card, flash, wipe, rise, glint, screenIn, featureText };
})();
