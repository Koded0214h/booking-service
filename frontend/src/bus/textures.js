// Every picture on the bus is drawn here on a canvas; there are no image files.
import * as THREE from "three";

function canvasTexture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Same "random" numbers on every load, so the bus always looks the same.
export function seededRandom(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// Adire: Yoruba indigo cloth, with patterns drawn in cassava paste before dyeing.
export function adireTexture() {
  return canvasTexture(512, 512, (ctx, size) => {
    const random = seededRandom(7);
    ctx.fillStyle = "#1d2f6f";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? "70,100,180" : "8,14,50"},0.07)`;
      ctx.beginPath();
      ctx.arc(random() * size, random() * size, 10 + random() * 40, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = ctx.fillStyle = "#d5def5";
    ctx.lineCap = "round";
    const cell = size / 2;

    const motifs = [
      () => {
        for (const r of [18, 42, 66, 90]) {
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, 7);
          ctx.stroke();
        }
        for (let i = 0; i < 16; i++) {
          ctx.beginPath();
          ctx.arc(54 * Math.cos((i * Math.PI) / 8), 54 * Math.sin((i * Math.PI) / 8), 4.5, 0, 7);
          ctx.fill();
        }
      },
      () => {
        for (let i = 0; i < 8; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI) / 4);
          ctx.beginPath();
          ctx.ellipse(54, 0, 38, 15, 0, 0, 7);
          ctx.moveTo(20, 0);
          ctx.lineTo(88, 0);
          ctx.stroke();
          ctx.restore();
        }
      },
      () => {
        for (let y = -3; y < 3; y++)
          for (let x = -3; x < 3; x++) {
            ctx.beginPath();
            ctx.moveTo(x * 31 + 3, y * 31 + 28);
            ctx.lineTo(x * 31 + 28, y * 31 + 28);
            ctx.lineTo(x * 31 + ((x + y) % 2 ? 28 : 3), y * 31 + 3);
            ctx.fill();
          }
      },
      () => {
        for (const side of [0, Math.PI]) {
          ctx.save();
          ctx.rotate(side);
          ctx.beginPath();
          for (let a = 0; a < 15; a += 0.2) ctx.lineTo(46 + a * 2.7 * Math.cos(a), a * 2.7 * Math.sin(a));
          ctx.stroke();
          ctx.restore();
        }
      },
    ];
    motifs.forEach((draw, i) => {
      const x = (i % 2) * cell;
      const y = Math.floor(i / 2) * cell;
      ctx.lineWidth = 5;
      ctx.strokeRect(x + 8, y + 8, cell - 16, cell - 16);
      ctx.save();
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.lineWidth = 6;
      draw();
      ctx.restore();
    });
  });
}

// The plaid of a Ghana-must-go bag.
export function plaidTexture(main, second) {
  return canvasTexture(256, 256, (ctx, size) => {
    ctx.fillStyle = "#f1efe8";
    ctx.fillRect(0, 0, size, size);
    ctx.globalAlpha = 0.72;
    for (const turn of [false, true]) {
      for (let i = 0; i < 4; i++) {
        const at = i * 64;
        for (const [offset, width, color] of [[4, 26, main], [38, 7, second], [50, 7, main]]) {
          ctx.fillStyle = color;
          if (turn) ctx.fillRect(0, at + offset, size, width);
          else ctx.fillRect(at + offset, 0, width, size);
        }
      }
    }
  });
}

export function textTexture(text, { width, height, color, background, font, stretch = 0.92 }) {
  return canvasTexture(width, height, (ctx) => {
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height * 0.53, width * stretch);
  });
}

export function plateTexture() {
  return canvasTexture(512, 192, (ctx, w, h) => {
    ctx.fillStyle = "#f7f7f2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#1f3f8f";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#0a8a4a";
    ctx.fillRect(26, 26, 16, 30);
    ctx.fillRect(58, 26, 16, 30);
    ctx.fillStyle = "#1f3f8f";
    ctx.textAlign = "center";
    ctx.font = "700 27px 'Hanken Grotesk Variable', sans-serif";
    ctx.fillText("LAGOS TO IBADAN", w / 2 + 24, 51);
    ctx.font = "800 94px 'Hanken Grotesk Variable', sans-serif";
    ctx.fillText("DAN 18 FO", w / 2, 150, w - 60);
  });
}

export function lampTexture() {
  return canvasTexture(256, 256, (ctx, size) => {
    const glow = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.22, "#fff6dd");
    glow.addColorStop(0.3, "#b9bdb8");
    glow.addColorStop(0.75, "#eef0ea");
    glow.addColorStop(1, "#8f9592");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
    for (let x = 8; x < size; x += 16) {
      ctx.fillStyle = "rgba(60,68,70,.28)";
      ctx.fillRect(x, 0, 3, size);
      ctx.fillStyle = "rgba(255,255,255,.4)";
      ctx.fillRect(x + 3, 0, 3, size);
    }
  });
}

// Asphalt, lane dashes and the red laterite roadside, fading out at the edges.
export function roadTexture(width) {
  const height = width / 2;
  return canvasTexture(width, height, (ctx) => {
    const random = seededRandom(21);
    const metre = width / 26;

    const speckle = (base, light, dark, amount) => {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 512;
      const t = tile.getContext("2d");
      t.fillStyle = base;
      t.fillRect(0, 0, 512, 512);
      for (let i = 0; i < amount; i++) {
        t.fillStyle = random() > 0.5 ? light : dark;
        const s = 1 + random() * 2.2;
        t.fillRect(random() * 512, random() * 512, s, s);
      }
      return ctx.createPattern(tile, "repeat");
    };

    ctx.fillStyle = speckle("#8d5f45", "rgba(188,146,116,.4)", "rgba(78,48,32,.4)", 12000);
    ctx.fillRect(0, 0, width, height);

    const top = height / 2 - 4.6 * metre;
    const bottom = height / 2 + 1.95 * metre;
    ctx.fillStyle = speckle("#565a5b", "rgba(160,165,165,.35)", "rgba(20,22,24,.4)", 14000);
    ctx.fillRect(0, top, width, bottom - top);
    // Where the tar crumbles into the red earth: grit, thicker close to the edge.
    for (let i = 0; i < 9000; i++) {
      const edge = i % 2 ? top : bottom;
      const away = (random() + random() + random() - 1.5) * 0.55 * metre;
      const outside = i % 2 ? away < 0 : away > 0;
      ctx.fillStyle = outside ? "rgba(88,90,90,.75)" : "rgba(141,95,69,.8)";
      const r = (0.006 + random() ** 4 * 0.035) * metre;
      ctx.beginPath();
      ctx.ellipse(random() * width, edge + away, r * 1.5, r, random() * 3, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(240,236,220,.86)";
    for (let x = -1; x < 14; x++) ctx.fillRect(x * 2.4 * metre, height / 2 - 1.75 * metre, 1.3 * metre, 0.12 * metre);

    // Keep only a soft oval around the bus, so the road melts into the page.
    ctx.globalCompositeOperation = "destination-in";
    ctx.translate(width / 2, height / 2);
    ctx.scale(1, 0.5);
    const fade = ctx.createRadialGradient(0, 0, width * 0.17, 0, 0, width * 0.47);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(0.55, "rgba(0,0,0,.72)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = fade;
    ctx.fillRect(-width, -width, width * 2, width * 2);
  });
}

// A soft dark patch under the bus, where the sun never reaches.
export function underShadowTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.filter = "blur(11px)";
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.roundRect(26, 26, w - 52, h - 52, 14);
    ctx.fill();
  });
}
