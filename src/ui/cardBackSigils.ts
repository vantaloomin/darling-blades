/**
 * Drawn looks for the card backs that have no picture on disk yet: the three
 * free backs for older sets and the three earned ones (docs/scene-art.md lists
 * the pictures they wait for). CardFrameFactory paints the shell, gradient and
 * gold border, then calls `draw` with the origin at the centre of the card.
 *
 * Phaser-free: a 2D canvas context is all a sigil needs.
 */
export interface DrawnCardBack {
  readonly shell: string;
  readonly innerTop: string;
  readonly innerBottom: string;
  readonly accent: string;
  readonly softAccent: string;
  readonly draw: (ctx: CanvasRenderingContext2D) => void;
}

type Ctx = CanvasRenderingContext2D;

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

function polygon(ctx: Ctx, points: readonly (readonly [number, number])[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

/** A cut gem: the outline filled, with the table and two facet lines over it. */
function gem(ctx: Ctx, x: number, y: number, r: number, fill: string, edge: string): void {
  ctx.save();
  ctx.translate(x, y);
  polygon(ctx, [[0, -r], [r * 0.82, -r * 0.3], [r * 0.6, r * 0.75], [-r * 0.6, r * 0.75], [-r * 0.82, -r * 0.3]]);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.16);
  ctx.strokeStyle = edge;
  ctx.stroke();
  polygon(ctx, [[0, -r * 0.55], [r * 0.4, -r * 0.1], [0, r * 0.4], [-r * 0.4, -r * 0.1]]);
  ctx.fillStyle = 'rgba(255,255,255,0.38)';
  ctx.fill();
  ctx.restore();
}

/** The same small flourish in all four corners. */
function corners(ctx: Ctx, color: string, draw: (ctx: Ctx) => void): void {
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
    ctx.save();
    ctx.scale(sx, sy);
    ctx.translate(-236, -356);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 5;
    draw(ctx);
    ctx.restore();
  }
}

function crown(ctx: Ctx, y: number, width: number, height: number, color: string, edge: string): void {
  const w = width / 2;
  polygon(ctx, [
    [-w * 0.82, y], [-w, y - height * 0.78], [-w * 0.5, y - height * 0.36], [0, y - height],
    [w * 0.5, y - height * 0.36], [w, y - height * 0.78], [w * 0.82, y],
  ]);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = edge;
  ctx.stroke();
  for (const [x, top] of [[-w, 0.78], [0, 1], [w, 0.78]] as const) {
    circle(ctx, x, y - height * top - 6, 10);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

const WUBRG = ['#f5edcf', '#5aa9f0', '#6d5a86', '#f0644c', '#5fc47a'] as const;

export const DRAWN_CARD_BACKS: Readonly<Record<string, DrawnCardBack>> = {
  'back-broken-sky-crane': {
    shell: '#0a1420',
    innerTop: '#2b5661',
    innerBottom: '#101c33',
    accent: '#e0b75e',
    softAccent: 'rgba(224,183,94,0.5)',
    draw(ctx) {
      const silver = '#dbe5ea';
      const dark = '#101c33';
      // The crack runs the height of the card, dark inside with gold edges.
      polygon(ctx, [
        [14, -330], [-26, -214], [30, -140], [-22, -36], [26, 62], [-24, 168], [18, 250], [-8, 336],
        [36, 246], [4, 168], [54, 58], [10, -36], [62, -146], [6, -214],
      ]);
      ctx.fillStyle = '#070d18';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#e0b75e';
      ctx.stroke();
      // Two raised wings, the same on both sides.
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        polygon(ctx, [
          [10, 34], [60, -40], [132, -118], [188, -138], [174, -98], [196, -84], [166, -56],
          [178, -34], [142, -16], [146, 8], [104, 16], [96, 40], [52, 44], [14, 78],
        ]);
        ctx.fillStyle = silver;
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = dark;
        ctx.stroke();
        ctx.restore();
      }
      // Body and tail, then the neck, head and beak.
      polygon(ctx, [[0, -10], [30, 40], [24, 96], [0, 146], [-24, 96], [-30, 40]]);
      ctx.fillStyle = silver;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = dark;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.bezierCurveTo(-34, -34, 30, -74, 0, -122);
      ctx.lineWidth = 24;
      ctx.strokeStyle = dark;
      ctx.stroke();
      ctx.lineWidth = 14;
      ctx.strokeStyle = silver;
      ctx.stroke();
      polygon(ctx, [[-8, -140], [-62, -118], [-8, -118]]);
      ctx.fillStyle = '#e0b75e';
      ctx.fill();
      circle(ctx, 0, -128, 18);
      ctx.fillStyle = silver;
      ctx.fill();
      circle(ctx, 3, -140, 9);
      ctx.fillStyle = '#c8553d';
      ctx.fill();
      corners(ctx, 'rgba(224,183,94,0.6)', (c) => {
        polygon(c, [[10, 10], [44, 14], [30, 30], [14, 44]]);
        c.stroke();
      });
    },
  },
  'back-grail-oath-chalice': {
    shell: '#0b1226',
    innerTop: '#2a4a86',
    innerBottom: '#101d40',
    accent: '#dfe8f5',
    softAccent: 'rgba(223,232,245,0.5)',
    draw(ctx) {
      const silver = '#dfe8f5';
      // Interlaced rings stand behind the cup.
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(223,232,245,0.34)';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        circle(ctx, Math.cos(a) * 108, Math.sin(a) * 108, 66);
        ctx.stroke();
      }
      circle(ctx, 0, 0, 128);
      ctx.fillStyle = '#152a57';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = silver;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-70, -72);
      ctx.bezierCurveTo(-66, 8, -34, 30, -13, 34);
      ctx.lineTo(-13, 66);
      ctx.quadraticCurveTo(-46, 72, -54, 90);
      ctx.lineTo(54, 90);
      ctx.quadraticCurveTo(46, 72, 13, 66);
      ctx.lineTo(13, 34);
      ctx.bezierCurveTo(34, 30, 66, 8, 70, -72);
      ctx.closePath();
      ctx.fillStyle = silver;
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -72, 70, 15, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#8ea6cc';
      ctx.fill();
      gem(ctx, 0, -20, 20, '#4b86e0', '#152a57');
      corners(ctx, 'rgba(223,232,245,0.6)', (c) => {
        circle(c, 24, 24, 22);
        c.stroke();
        circle(c, 46, 24, 22);
        c.stroke();
        circle(c, 24, 46, 22);
        c.stroke();
      });
    },
  },
  'back-sands-of-the-duat-sun': {
    shell: '#0c1130',
    innerTop: '#24368a',
    innerBottom: '#111844',
    accent: '#f3c04f',
    softAccent: 'rgba(243,192,79,0.5)',
    draw(ctx) {
      const gold = '#f3c04f';
      ctx.strokeStyle = gold;
      ctx.fillStyle = gold;
      for (let i = 0; i < 24; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 12);
        polygon(ctx, [[-9, -98], [0, i % 2 === 0 ? -188 : -146], [9, -98]]);
        ctx.fillStyle = i % 2 === 0 ? gold : '#2fb3a8';
        ctx.fill();
        ctx.restore();
      }
      circle(ctx, 0, 0, 84);
      ctx.fillStyle = '#e2562f';
      ctx.fill();
      ctx.lineWidth = 12;
      ctx.strokeStyle = gold;
      ctx.stroke();
      // Folded wings under the disc.
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(18, 206 + i * 17);
          ctx.quadraticCurveTo(110 - i * 10, 208 + i * 19, 186 - i * 30, 168 + i * 25);
          ctx.lineWidth = 11;
          ctx.strokeStyle = i % 2 === 0 ? gold : '#2fb3a8';
          ctx.stroke();
        }
        ctx.restore();
      }
      corners(ctx, 'rgba(243,192,79,0.75)', (c) => {
        for (let i = 0; i < 3; i++) c.strokeRect(6, 6, 60 - i * 18, 60 - i * 18);
      });
    },
  },
  'back-drowned-deep-lantern': {
    shell: '#041411',
    innerTop: '#0f4d43',
    innerBottom: '#04201d',
    accent: '#a6f7b8',
    softAccent: 'rgba(166,247,184,0.42)',
    draw(ctx) {
      const glow = ctx.createRadialGradient(0, 10, 10, 0, 10, 230);
      glow.addColorStop(0, 'rgba(166,247,184,0.75)');
      glow.addColorStop(0.45, 'rgba(110,220,160,0.22)');
      glow.addColorStop(1, 'rgba(110,220,160,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-240, -230, 480, 480);
      // Weed on both sides, rooted at the bottom edge.
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const x = side * (112 + i * 46);
          ctx.beginPath();
          ctx.moveTo(x, 372);
          ctx.bezierCurveTo(x - side * 50, 270, x + side * 44, 190 + i * 30, x - side * 16, 80 + i * 62);
          ctx.lineWidth = 15 - i * 2;
          ctx.strokeStyle = i % 2 === 0 ? '#1f7a5c' : '#2b9a72';
          ctx.stroke();
        }
      }
      const brass = '#d2b06a';
      ctx.strokeStyle = brass;
      ctx.fillStyle = brass;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(0, -124, 40, Math.PI, 0);
      ctx.stroke();
      polygon(ctx, [[-54, -92], [54, -92], [34, -124], [-34, -124]]);
      ctx.fill();
      polygon(ctx, [[-62, 122], [62, 122], [52, 96], [-52, 96]]);
      ctx.fill();
      polygon(ctx, [[-48, -92], [48, -92], [58, 96], [-58, 96]]);
      ctx.fillStyle = 'rgba(190,255,205,0.88)';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -92);
      ctx.lineTo(0, 96);
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.bezierCurveTo(38, 4, 30, 52, 0, 56);
      ctx.bezierCurveTo(-30, 52, -38, 4, 0, -40);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      for (const [x, y, r] of [[96, -120, 11], [124, -186, 7], [-108, -160, 9], [-84, -224, 13], [70, -262, 8]] as const) {
        circle(ctx, x, y, r);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(200,255,220,0.7)';
        ctx.stroke();
      }
    },
  },
  'back-reward-gauntlet': {
    shell: '#120f10',
    innerTop: '#4d3a3a',
    innerBottom: '#1b1315',
    accent: '#f2c65a',
    softAccent: 'rgba(242,198,90,0.55)',
    draw(ctx) {
      const iron = '#9aa1ad';
      ctx.beginPath();
      ctx.moveTo(-142, 226);
      ctx.lineTo(-142, -10);
      ctx.arc(0, -10, 142, Math.PI, 0);
      ctx.lineTo(142, 226);
      ctx.closePath();
      ctx.fillStyle = '#0c090b';
      ctx.fill();
      ctx.save();
      ctx.clip();
      const fire = ctx.createRadialGradient(0, 210, 10, 0, 210, 260);
      fire.addColorStop(0, 'rgba(255,150,60,0.9)');
      fire.addColorStop(0.5, 'rgba(190,50,30,0.45)');
      fire.addColorStop(1, 'rgba(60,10,10,0)');
      ctx.fillStyle = fire;
      ctx.fillRect(-150, -160, 300, 390);
      ctx.strokeStyle = iron;
      ctx.lineWidth = 11;
      for (let x = -96; x <= 96; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, -170);
        ctx.lineTo(x, 196);
        ctx.stroke();
        polygon(ctx, [[x - 13, 192], [x + 13, 192], [x, 222]]);
        ctx.fillStyle = iron;
        ctx.fill();
      }
      for (const y of [-40, 50, 140]) {
        ctx.beginPath();
        ctx.moveTo(-142, y);
        ctx.lineTo(142, y);
        ctx.stroke();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.moveTo(-142, 230);
      ctx.lineTo(-142, -10);
      ctx.arc(0, -10, 142, Math.PI, 0);
      ctx.lineTo(142, 230);
      ctx.lineWidth = 20;
      ctx.strokeStyle = '#6f6a72';
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#f2c65a';
      ctx.stroke();
      crown(ctx, -186, 176, 84, '#f2c65a', '#5a3f0d');
      gem(ctx, 0, -210, 15, '#e23b3b', '#5a3f0d');
      corners(ctx, '#f2c65a', (c) => {
        polygon(c, [[0, 0], [62, 0], [0, 62]]);
        c.stroke();
        circle(c, 17, 17, 7);
        c.fill();
      });
    },
  },
  'back-reward-hundred-darlings': {
    shell: '#1c0a14',
    innerTop: '#8a2c55',
    innerBottom: '#360f24',
    accent: '#f6c2a6',
    softAccent: 'rgba(246,194,166,0.6)',
    draw(ctx) {
      const roseGold = '#f6c2a6';
      const stones = ['#ff7da8', '#ffd9a0', '#f5f0ff', '#c79bff', '#8fd8ff'];
      circle(ctx, 0, 0, 178);
      ctx.lineWidth = 34;
      ctx.strokeStyle = '#4a1530';
      ctx.stroke();
      for (const r of [160, 196]) {
        circle(ctx, 0, 0, r);
        ctx.lineWidth = 5;
        ctx.strokeStyle = roseGold;
        ctx.stroke();
      }
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10 - Math.PI / 2;
        gem(ctx, Math.cos(a) * 178, Math.sin(a) * 178, 13, stones[i % stones.length], '#4a1530');
      }
      crown(ctx, 62, 206, 132, roseGold, '#5b2136');
      for (const x of [-52, 0, 52]) gem(ctx, x, 32, 15, '#ff5f92', '#5b2136');
      corners(ctx, roseGold, (c) => {
        c.beginPath();
        c.moveTo(4, 74);
        c.quadraticCurveTo(6, 6, 74, 4);
        c.stroke();
        gem(c, 28, 28, 14, '#ff7da8', '#4a1530');
      });
    },
  },
  'back-reward-every-card': {
    shell: '#0b0a10',
    innerTop: '#3b3550',
    innerBottom: '#14121f',
    accent: '#ffd970',
    softAccent: 'rgba(255,217,112,0.62)',
    draw(ctx) {
      const gold = '#ffd970';
      for (let i = 0; i < 40; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 20);
        ctx.beginPath();
        ctx.moveTo(0, -196);
        ctx.lineTo(0, i % 4 === 0 ? -238 : -214);
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(255,217,112,0.7)';
        ctx.stroke();
        ctx.restore();
      }
      circle(ctx, 0, 0, 186);
      ctx.fillStyle = '#8a641a';
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = gold;
      ctx.stroke();
      const at = (i: number, r: number): readonly [number, number] => {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
      };
      circle(ctx, 0, 0, 128);
      ctx.lineWidth = 7;
      ctx.strokeStyle = gold;
      ctx.stroke();
      WUBRG.forEach((color, i) => {
        const [x, y] = at(i, 128);
        circle(ctx, x, y, 38);
        ctx.fillStyle = '#2a1d06';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = gold;
        ctx.stroke();
        gem(ctx, x, y, 26, color, '#2a1d06');
      });
      circle(ctx, 0, 0, 34);
      ctx.fillStyle = gold;
      ctx.fill();
      gem(ctx, 0, 0, 22, '#ffffff', '#8a641a');
      corners(ctx, gold, (c) => {
        circle(c, 30, 30, 24);
        c.stroke();
        polygon(c, [[30, 12], [48, 30], [30, 48], [12, 30]]);
        c.fill();
      });
    },
  },
};
