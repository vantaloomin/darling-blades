/* Builds one vertical short into #stage, chosen by window.SHORT. Five bars each: four of content, one end card. */
(() => {
  const { BASE, BEAT, BAR, $, wordmark, card, flash, wipe, rise, glint } = Kit;
  const stage = $('#stage');
  const bar = (n) => n * BAR;
  const HALF = BEAT / 2;
  const tl = gsap.timeline({ paused: true });
  const el = (html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    const node = t.content.firstChild;
    stage.appendChild(node);
    return node;
  };
  const bg = (path, cls = '') => el(`<div class="bg ${cls}" style="background-image:url('${BASE}assets/${path}')"></div>`);
  /** A panel is one stretch of the short; only one shows at a time. */
  function panel(from, to, build) {
    const node = el('<div class="panel"></div>');
    build(node);
    if (from > 0) {
      tl.set(node, { autoAlpha: 0 }, 0);
      tl.set(node, { autoAlpha: 1 }, from);
    }
    if (to < bar(5)) tl.set(node, { autoAlpha: 0 }, to);
    return node;
  }
  const into = (node, html) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    const child = t.content.firstChild;
    node.appendChild(child);
    return child;
  };
  const PACKS = ['pack-art', 'pack-art-ragnarok', 'pack-art-celtic-fae', 'pack-art-arthurian-court', 'pack-art-gothic-monsters', 'pack-art-dark-tales',
    'pack-art-yokai-nights', 'pack-art-sands-of-the-duat', 'pack-art-starborne', 'pack-art-drowned-deep', 'pack-art-first-dawn', 'pack-art-core-set-2'];

  function endCard() {
    panel(bar(4), bar(5), (p) => {
      into(p, `<div class="bg" id="end-bg" style="background-image:url('${BASE}assets/story/bg-mandate-sky.webp');filter:blur(4px) brightness(0.55) saturate(1.1)"></div>`);
      into(p, '<div class="shade"></div>');
      const block = into(p, '<div class="endcard"><div class="wordmark" id="wm1"></div><div class="wordmark" id="wm2"></div><span class="rule center" id="end-rule"></span><span class="sub" id="end-sub">Free in your browser</span><span class="url" id="end-url">bladedarlings.com</span></div>');
      wordmark(block.querySelector('#wm1'), 'DARLING');
      wordmark(block.querySelector('#wm2'), 'BLADES');
    });
    flash(tl, bar(4), 0.9);
    tl.fromTo('#end-bg', { scale: 1.12 }, { scale: 1.0, duration: BAR, ease: 'power1.out' }, bar(4));
    tl.fromTo('.endcard .ch', { y: 60, opacity: 0, scale: 1.2 }, { y: 0, opacity: 1, scale: 1, duration: 0.45, ease: 'power3.out', stagger: 0.03 }, bar(4) + 0.1);
    tl.fromTo('#end-rule', { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'power2.out' }, bar(4) + 0.55);
    rise(tl, '#end-sub', bar(4) + BEAT);
    rise(tl, '#end-url', bar(4) + BEAT * 1.6);
  }

  const SHORTS = {
    // 24 card faces on the half beat while the count runs up, then the twelve boosters.
    cards() {
      const CAST = ['tk-shu-guanyu', 'gk-zeus', 'rg-hel', 'cf-titania-silver-court', 'ac-artoria-once-future', 'gm-carmilla-crimson-host', 'dt-glass-coffin-queen', 'yn-kitsune-neon-tyrant',
        'sd-bastet-mistress-of-the-ninth-return', 'sb-eclipse-red-queen', 'dd-mother-hydra', 'fd-oru-tyrant-queen', 'cs2-yutu', 'tk-wei-caocao', 'cs2-hippolyta', 'gk-athena',
        'rg-freya', 'cf-morrigan-black-wing', 'ac-morgan-thorn-crown', 'dt-midnight-glass-runner', 'sd-anubis-who-holds-the-scale', 'fd-ashka-fire-walker', 'cs2-circe', 'gk-zeus-fa'];
      panel(0, bar(3), (p) => {
        into(p, `<div class="bg" style="background-image:url('${BASE}assets/story/bg-moon-palace.webp')"></div>`);
        into(p, '<div class="shade"></div>');
        into(p, '<div class="top"><span class="big gold num" id="num">0</span><span class="big" style="font-size:84px">cards</span></div>');
        const spot = into(p, '<div class="spot" style="top:1120px"></div>');
        CAST.forEach((id, i) => {
          const c = card(spot, id, { w: 700 });
          const t = i * HALF;
          const tilt = ((i * 37) % 9) - 4;
          tl.fromTo(c, { scale: 1.6, opacity: 0, rotation: tilt * 3 }, { scale: 1, opacity: 1, rotation: tilt, duration: 0.2, ease: 'power4.out' }, t);
          glint(tl, c.querySelector('.glint'), t + 0.05, 0.3);
          if (i < CAST.length - 1) tl.to(c, { scale: 0.9, filter: 'brightness(0.45)', duration: 0.25 }, t + HALF);
          if (i < CAST.length - 2) tl.to(c, { opacity: 0, duration: 0.15 }, t + HALF * 2);
        });
      });
      const counter = { n: 0 };
      const num = $('#num');
      tl.to(counter, { n: 1898, duration: bar(3) - HALF * 2, ease: 'power2.inOut', onUpdate: () => { num.textContent = Math.round(counter.n).toLocaleString('en-US'); } }, 0);
      tl.fromTo('#num', { scale: 1.12 }, { scale: 1, duration: 0.35, ease: 'back.out(3)' }, bar(3) - HALF * 2);
      panel(bar(3), bar(4), (p) => {
        into(p, `<div class="bg" style="background-image:url('${BASE}assets/scenes/scene-shop.webp')"></div>`);
        into(p, '<div class="shade"></div>');
        into(p, '<div class="top"><span class="big gold" id="sets-big">Twelve sets</span></div>');
        const grid = into(p, '<div class="packgrid"></div>');
        for (const name of PACKS) into(grid, `<div class="pack" style="background-image:url('${BASE}assets/packs/${name}.webp')"></div>`);
      });
      flash(tl, bar(3), 0.5);
      wipe(tl, '#sets-big', bar(3) + 0.1);
      tl.fromTo('.packgrid .pack', { y: 60, opacity: 0, scale: 0.8 }, { y: 0, opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)', stagger: 0.07 }, bar(3) + 0.1);
    },

    // A pack shakes and bursts; five cards land one per beat, the Full Art last.
    packs() {
      const PULLS = ['cs2-circe', 'cs2-cerberus', 'cs2-nuwa', 'cs2-hippolyta', 'cs2-yutu-fa'];
      panel(0, bar(4), (p) => {
        into(p, `<div class="bg" id="pk-bg" style="background-image:url('${BASE}assets/scenes/scene-packopening.webp')"></div>`);
        into(p, '<div class="shade"></div>');
        into(p, '<div class="top"><span class="kicker" id="pk-kick">Core Set II</span><span class="big" id="pk-big">Open a pack</span></div>');
        const spot = into(p, '<div class="spot" style="top:1060px"></div>');
        const pulls = PULLS.map((id) => card(spot, id, { w: 640 }));
        into(spot, `<div class="bigpack" id="bigpack" style="background-image:url('${BASE}assets/packs/pack-art-core-set-2.webp')"></div>`);
        into(p, '<div class="low" style="top:1640px"><span class="sub" id="pk-sub">Every pack lists its exact odds</span></div>');
        tl.fromTo('#bigpack', { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: 'back.out(2)' }, 0);
        tl.to('#bigpack', { rotation: 3, duration: 0.08, repeat: 13, yoyo: true, ease: 'sine.inOut' }, BEAT * 1.5);
        tl.to('#bigpack', { scale: 1.5, opacity: 0, duration: 0.3, ease: 'power2.in' }, bar(1) - 0.3);
        flash(tl, bar(1), 0.7);
        pulls.forEach((c, i) => {
          const t = bar(1) + i * BEAT * 1.5;
          const last = i === pulls.length - 1;
          tl.fromTo(c, { scale: 1.7, opacity: 0, rotation: (i % 2 ? 1 : -1) * 10 }, { scale: 1, opacity: 1, rotation: (i % 2 ? 1 : -1) * 2, duration: 0.25, ease: 'power4.out' }, t);
          glint(tl, c.querySelector('.glint'), t + 0.1, 0.5);
          if (!last) tl.to(c, { x: (i - 1.5) * 150, y: 380, scale: 0.34, rotation: (i - 1.5) * 6, duration: 0.4, ease: 'power3.inOut' }, t + BEAT * 1.5 - 0.3);
          else {
            flash(tl, t, 0.6);
            tl.to(c, { scale: 1.08, y: -90, duration: bar(4) - t, ease: 'power1.out' }, t + 0.25);
            glint(tl, c.querySelector('.glint'), t + 1.2, 0.8);
          }
        });
        rise(tl, '#pk-kick', 0.1, 0.4, 14);
        wipe(tl, '#pk-big', 0.2);
        rise(tl, '#pk-sub', bar(1) + 0.3);
        tl.fromTo('#pk-bg', { scale: 1.12 }, { scale: 1, duration: bar(4), ease: 'none' }, 0);
      });
    },

    // The three Story heroines, a bar each, then the map.
    story() {
      const CAST = [
        ['pt-guanyu-fierce', 'story/bg-crater-dawn.webp', 'Guan Yu', 'Saint of War'],
        ['pt-persephone-wry', 'story/bg-underworld-gate.webp', 'Persephone', 'Queen of Two Courts'],
        ['pt-yutu-grin', 'story/bg-moon-palace.webp', 'Yutu', 'Jade Rabbit of the Moon Palace'],
      ];
      CAST.forEach(([pt, back, name, title], i) => {
        panel(bar(i), bar(i + 1), (p) => {
          into(p, `<div class="bg bright" id="st-bg${i}" style="background-image:url('${BASE}assets/${back}')"></div>`);
          into(p, `<img class="portrait" id="st-pt${i}" src="${BASE}assets/story/${pt}.webp" alt="" />`);
          into(p, '<div class="shade floor"></div>');
          into(p, '<div class="top"><span class="kicker">Story Mode</span></div>');
          into(p, `<div class="low" id="st-low${i}" style="top:1340px"><span class="big gold">${name}</span><span class="rule center"></span><span class="sub">${title}</span></div>`);
        });
        flash(tl, bar(i), i ? 0.6 : 0.3);
        tl.fromTo(`#st-bg${i}`, { scale: 1.15 }, { scale: 1, duration: BAR, ease: 'power1.out' }, bar(i));
        tl.fromTo(`#st-pt${i}`, { xPercent: -50, y: 140, opacity: 0 }, { xPercent: -50, y: 0, opacity: 1, duration: 0.7, ease: 'expo.out' }, bar(i));
        tl.to(`#st-pt${i}`, { scale: 1.05, transformOrigin: '50% 100%', duration: BAR - 0.7, ease: 'none' }, bar(i) + 0.7);
        wipe(tl, `#st-low${i} .big`, bar(i) + 0.25);
        tl.fromTo(`#st-low${i} .rule`, { scaleX: 0 }, { scaleX: 1, duration: 0.5, ease: 'power2.out' }, bar(i) + 0.4);
        rise(tl, `#st-low${i} .sub`, bar(i) + 0.55);
      });
      panel(bar(3), bar(4), (p) => {
        into(p, `<div class="bg" style="background-image:url('${BASE}assets/story/bg-mandate-sky.webp')"></div>`);
        into(p, '<div class="shade"></div>');
        into(p, '<div class="top" style="top:300px"><span class="kicker">Story Mode</span><span class="big gold" id="st-title" style="font-size:104px">The Fallen Mandate</span></div>');
        into(p, `<div class="vstage"><div class="screen" id="st-map"><img src="${BASE}assets/ui/p-story-map.jpg" alt="" /><div class="glint"></div></div></div>`);
        into(p, '<div class="low" style="top:1230px"><span class="sub" id="st-sub">Act 1, then an endless run</span></div>');
      });
      flash(tl, bar(3), 0.6);
      wipe(tl, '#st-title', bar(3) + 0.15);
      tl.fromTo('#st-map', { rotationX: 30, y: 200, opacity: 0 }, { rotationX: 8, y: 0, opacity: 1, duration: 0.8, ease: 'expo.out' }, bar(3) + 0.1);
      tl.to('#st-map', { rotationX: 2, scale: 1.04, duration: BAR - 0.9, ease: 'none' }, bar(3) + 0.9);
      glint(tl, '#st-map .glint', bar(3) + 0.6, 1.0);
      rise(tl, '#st-sub', bar(3) + 0.6);
    },

    // Twelve of the Gauntlet's bosses, one per beat, then the ladder.
    bosses() {
      const CAST = [
        ['tk-wei-caocao', 'Cao Cao'], ['rg-hel', 'Hel, Queen of Mist'], ['gm-carmilla-crimson-host', 'Carmilla, Crimson Host'], ['dt-glass-coffin-queen', 'Glass-Coffin Queen'],
        ['yn-kitsune-neon-tyrant', 'Kitsune Neon Tyrant'], ['sd-anubis-who-holds-the-scale', 'Anubis, Who Holds the Scale'], ['ac-artoria-once-future', 'Artoria, Once and Future Queen'],
        ['cf-titania-silver-court', 'Titania'], ['fd-oru-tyrant-queen', 'The Tyrant Queen'], ['tk-jin-simayi', 'Sima Yi'], ['gk-hera', 'Hera'], ['ac-morgan-thorn-crown', 'Morgan of the Thorn Crown'],
      ];
      panel(0, bar(3), (p) => {
        into(p, `<div class="bg" id="bs-bg" style="background-image:url('${BASE}assets/scenes/scene-gauntlet.webp')"></div>`);
        into(p, '<div class="shade"></div>');
        into(p, '<div class="top"><span class="kicker">Avatar Gauntlet</span><span class="big gold" style="font-size:132px">28 bosses</span></div>');
        const spot = into(p, '<div class="spot" style="top:1130px"></div>');
        CAST.forEach(([id, name], i) => {
          const b = into(spot, `<div><div class="boss" style="background-image:url('${BASE}assets/art/${id}.webp')"></div><span class="big boss-name">${name}</span></div>`);
          const t = i * BEAT;
          const side = i % 2 ? 1 : -1;
          tl.fromTo(b, { x: side * 700, rotation: side * 10, opacity: 0 }, { x: 0, rotation: side * 1.5, opacity: 1, duration: 0.28, ease: 'power4.out' }, t);
          tl.to(b, { scale: 1.04, duration: BEAT - 0.28, ease: 'none' }, t + 0.28);
          if (i < CAST.length - 1) tl.set(b, { autoAlpha: 0 }, t + BEAT);
        });
        tl.fromTo('#bs-bg', { scale: 1.12 }, { scale: 1, duration: bar(3), ease: 'none' }, 0);
      });
      panel(bar(3), bar(4), (p) => {
        into(p, `<div class="bg" style="background-image:url('${BASE}assets/scenes/scene-gauntlet.webp')"></div>`);
        into(p, '<div class="shade"></div>');
        into(p, '<div class="top" style="top:300px"><span class="kicker">Avatar Gauntlet</span><span class="big" id="bs-title" style="font-size:104px">A new lineup every day</span></div>');
        into(p, `<div class="vstage" style="top:760px"><div class="screen" id="bs-screen"><img src="${BASE}assets/ui/p-gauntlet.jpg" alt="" /><div class="glint"></div></div></div>`);
        into(p, '<div class="low" style="top:1330px"><span class="sub" id="bs-sub">A loss ends the run</span></div>');
      });
      flash(tl, bar(3), 0.6);
      wipe(tl, '#bs-title', bar(3) + 0.15);
      tl.fromTo('#bs-screen', { rotationX: 30, y: 200, opacity: 0 }, { rotationX: 8, y: 0, opacity: 1, duration: 0.8, ease: 'expo.out' }, bar(3) + 0.1);
      tl.to('#bs-screen', { rotationX: 2, scale: 1.04, duration: BAR - 0.9, ease: 'none' }, bar(3) + 0.9);
      glint(tl, '#bs-screen .glint', bar(3) + 0.6, 1.0);
      rise(tl, '#bs-sub', bar(3) + 0.6);
    },
  };

  SHORTS[window.SHORT]();
  endCard();
  window.__timelines = window.__timelines || {};
  window.__timelines['main'] = tl;
})();
