import { ARENA_HEIGHT, ARENA_WIDTH, EMERALD_COLORS, POWERUP_INFO } from './levels';
import type {
  BoneWallHazard,
  EnemyEntity,
  GasterBlaster,
  LevelConfig,
  PlayerSnapshot,
  ProjectileEntity,
  WorldPickup,
} from './types';

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function renderStaticArenaLayer(
  targetCanvas: HTMLCanvasElement,
  level: LevelConfig
): void {
  targetCanvas.width = ARENA_WIDTH;
  targetCanvas.height = ARENA_HEIGHT;
  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = level.palette.floorA;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  if (level.environment === 'void') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    const tile = 64;
    for (let x = 0; x <= ARENA_WIDTH; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= ARENA_HEIGHT; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_WIDTH, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, ARENA_WIDTH - 48, ARENA_HEIGHT - 48);
    return;
  }

  const tileSize = 40;
  for (let gx = 0; gx < ARENA_WIDTH; gx += tileSize) {
    for (let gy = 0; gy < ARENA_HEIGHT; gy += tileSize) {
      const odd = ((gx / tileSize) + (gy / tileSize)) % 2 === 0;
      ctx.fillStyle = odd ? level.palette.floorA : level.palette.floorB;
      ctx.fillRect(gx, gy, tileSize, tileSize);

      if (((gx * 7 + gy * 13) % 5) === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fillRect(gx + 6, gy + 8, 8, 4);
      }
    }
  }

  if (level.environment === 'mineshaft') {
    px(ctx, 40, 118, ARENA_WIDTH - 80, 4, '#57534e');
    px(ctx, 40, 134, ARENA_WIDTH - 80, 4, '#57534e');
    for (let tx = 56; tx < ARENA_WIDTH - 60; tx += 28) {
      px(ctx, tx, 114, 8, 28, '#451a03');
    }
  }

  // Outer perimeter walls
  ctx.fillStyle = level.palette.wall;
  ctx.fillRect(0, 0, ARENA_WIDTH, 28);
  ctx.fillRect(0, ARENA_HEIGHT - 28, ARENA_WIDTH, 28);
  ctx.fillRect(0, 0, 28, ARENA_HEIGHT);
  ctx.fillRect(ARENA_WIDTH - 28, 0, 28, ARENA_HEIGHT);

  // Static hazard bases
  for (const h of level.hazards) {
    if (h.kind === 'pit') {
      px(ctx, h.x, h.y, h.w, h.h, '#050608');
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.strokeRect(h.x, h.y, h.w, h.h);
    } else if (h.kind === 'quicksand') {
      px(ctx, h.x, h.y, h.w, h.h, '#926c3d');
      ctx.strokeStyle = '#d4a359';
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x + 6, h.y + 6, h.w - 12, h.h - 12);
    } else if (h.kind === 'spikes') {
      px(ctx, h.x, h.y, h.w, h.h, '#1e293b');
      for (let sx = h.x + 8; sx < h.x + h.w - 8; sx += 18) {
        for (let sy = h.y + 8; sy < h.y + h.h - 8; sy += 18) {
          px(ctx, sx, sy, 8, 8, '#cbd5e1');
          px(ctx, sx + 2, sy + 2, 4, 4, '#ef4444');
        }
      }
    }
  }

  // Elevated platforms (jumpable with Space)
  for (const p of level.platforms) {
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(p.x + 6, p.y + p.h, p.w, p.elevation);

    const sideColor =
      p.kind === 'wood' ? '#5c3a21' :
      p.kind === 'ice' ? '#64748b' :
      p.kind === 'sandstone' ? '#855829' :
      p.kind === 'moss' ? '#14532d' :
      p.kind === 'coral' ? '#0e7490' :
      p.kind === 'obsidian' ? '#2e1065' : '#283244';
    px(ctx, p.x, p.y + p.h - 4, p.w, p.elevation, sideColor);

    const topColor =
      p.kind === 'wood' ? '#855836' :
      p.kind === 'ice' ? '#bae6fd' :
      p.kind === 'sandstone' ? '#d9a05b' :
      p.kind === 'moss' ? '#2e6f40' :
      p.kind === 'coral' ? '#14b8a6' :
      p.kind === 'obsidian' ? '#4c1d95' : '#475569';
    px(ctx, p.x, p.y, p.w, p.h, topColor);

    // Pixel brick/plank texture inside platform
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let by = p.y + 24; by < p.y + p.h - 8; by += 24) {
      ctx.fillRect(p.x + 4, by, p.w - 8, 2);
    }
    for (let bx = p.x + 32; bx < p.x + p.w - 12; bx += 42) {
      ctx.fillRect(bx, p.y + 4, 2, p.h - 8);
    }
    // Corner pixel studs & crisp top rim highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(p.x + 2, p.y + 2, p.w - 4, 3);
    ctx.fillRect(p.x + 6, p.y + 6, 4, 4);
    ctx.fillRect(p.x + p.w - 10, p.y + 6, 4, 4);
    ctx.fillRect(p.x + 6, p.y + p.h - 10, 4, 4);
    ctx.fillRect(p.x + p.w - 10, p.y + p.h - 10, 4, 4);

    ctx.strokeStyle = 'rgba(15,23,42,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  }
}

export function drawArenaEnvironment(
  ctx: CanvasRenderingContext2D,
  level: LevelConfig,
  time: number,
  cachedLayer?: HTMLCanvasElement | null
): void {
  if (cachedLayer) {
    ctx.drawImage(cachedLayer, 0, 0);
  }

  if (level.environment === 'void') {
    return;
  }

  if (level.environment === 'sea') {
    ctx.fillStyle = 'rgba(34, 211, 238, 0.06)';
    for (let i = 0; i < 6; i++) {
      const cy = 90 + i * 115 + Math.sin(time * 1.4 + i) * 14;
      ctx.fillRect(40, cy, ARENA_WIDTH - 80, 14);
    }
  } else if (level.environment === 'mountain') {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.35)';
    for (let i = 0; i < 20; i++) {
      const sx = (i * 97 + time * 55) % ARENA_WIDTH;
      const sy = (i * 61 + time * 24) % ARENA_HEIGHT;
      ctx.fillRect(sx, sy, 4, 4);
    }
  } else if (level.environment === 'forest') {
    for (let i = 0; i < 14; i++) {
      const fx = (i * 113 + Math.sin(time + i) * 30) % ARENA_WIDTH;
      const fy = (i * 79 + Math.cos(time * 0.8 + i) * 24) % ARENA_HEIGHT;
      px(ctx, fx, fy, 4, 4, 'rgba(163, 230, 53, 0.4)');
    }
  } else if (level.environment === 'nether') {
    for (let i = 0; i < 16; i++) {
      const ex = (i * 89) % ARENA_WIDTH;
      const ey = ARENA_HEIGHT - ((time * 42 + i * 51) % ARENA_HEIGHT);
      px(ctx, ex, ey, 4, 4, 'rgba(251, 146, 60, 0.5)');
    }
  }

  // Wall torches / lamps
  if (level.environment === 'dungeon' || level.environment === 'mineshaft' || level.environment === 'nether') {
    const flameColor = level.environment === 'mineshaft' ? '#38bdf8' : '#fb923c';
    for (let tx = 140; tx < ARENA_WIDTH - 100; tx += 250) {
      const flicker = Math.sin(time * 12 + tx) * 2;
      px(ctx, tx, 14, 6, 12, '#78350f');
      px(ctx, tx - 2, 6 + flicker * 0.4, 10, 10, flameColor);
      ctx.fillStyle = `${flameColor}1c`;
      ctx.beginPath();
      ctx.arc(tx + 3, 18, 48 + flicker * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Animated hazards (lava, geyser)
  for (const h of level.hazards) {
    if (h.kind === 'lava') {
      px(ctx, h.x, h.y, h.w, h.h, '#dc2626');
      const pulse = Math.sin(time * 5 + h.x) * 4;
      px(ctx, h.x + 8, h.y + 8 + pulse, h.w - 16, h.h - 16, '#f97316');
      px(ctx, h.x + 18, h.y + 24 - pulse, h.w - 36, h.h - 48, '#facc15');
    } else if (h.kind === 'geyser') {
      px(ctx, h.x, h.y, h.w, h.h, '#0e7490');
      const r = 10 + Math.sin(time * 7 + h.x) * 4;
      ctx.fillStyle = 'rgba(165, 243, 252, 0.55)';
      ctx.beginPath();
      ctx.arc(h.x + h.w / 2, h.y + h.h / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerSnapshot,
  time: number
): void {
  const groundX = p.x;
  const groundY = p.y;
  const drawY = p.y - p.z;

  // Ground shadow scales down as player jumps higher
  const shadowScale = Math.max(0.45, 1 - p.z / 160);
  ctx.fillStyle = p.isSuper ? 'rgba(250, 204, 21, 0.35)' : 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(groundX, groundY + 14, 15 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(groundX, drawY);
  ctx.scale(p.squashX, p.squashY);

  // Super Form golden aura
  if (p.isSuper) {
    const pulse = Math.sin(time * 18) * 4;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
    ctx.beginPath();
    ctx.arc(0, -4, 30 + pulse, 0, Math.PI * 2);
    ctx.fill();

    // Spiky golden aura pixels
    for (let i = 0; i < 6; i++) {
      const ang = time * 5 + (i * Math.PI) / 3;
      const ax = Math.cos(ang) * 24;
      const ay = Math.sin(ang) * 22 - 4;
      px(ctx, ax - 3, ay - 3, 6, 6, '#fef08a');
    }
  }

  // Aegis Shield aura
  if (p.shieldTimer > 0) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -4, 26, 0, Math.PI * 2);
    ctx.stroke();
  }

  const walkBob = p.z <= 1 ? Math.sin(p.walkDistance * 0.12) * 2.5 : 0;
  const flash = p.invulnTimer > 0 && Math.floor(time * 24) % 2 === 0 && !p.isSuper;

  const cloakColor = flash ? '#ffffff' : p.isSuper ? '#facc15' : '#2563eb';
  const trimColor = flash ? '#ffffff' : p.isSuper ? '#fef9c3' : '#93c5fd';
  const bodyColor = flash ? '#ffffff' : p.isSuper ? '#eab308' : '#1e293b';
  const bootColor = p.isSuper ? '#fef08a' : '#78350f';

  // Boots
  px(ctx, -9, 6 + walkBob * 0.4, 7, 8, bootColor);
  px(ctx, 2, 6 - walkBob * 0.4, 7, 8, bootColor);

  // Torso / Tunic
  px(ctx, -10, -8 + walkBob, 20, 16, bodyColor);
  px(ctx, -12, -10 + walkBob, 24, 12, cloakColor);

  // Head + Hood / Super Spiky Hair
  px(ctx, -9, -22 + walkBob, 18, 14, '#fde68a');
  if (p.isSuper) {
    // Radiant golden Super hair spikes!
    px(ctx, -11, -28 + walkBob, 22, 9, '#facc15');
    px(ctx, -14, -32 + walkBob, 8, 8, '#fef08a');
    px(ctx, -4, -35 + walkBob, 8, 9, '#fef08a');
    px(ctx, 6, -32 + walkBob, 8, 8, '#fef08a');
  } else {
    px(ctx, -11, -26 + walkBob, 22, 9, cloakColor);
    px(ctx, -11, -20 + walkBob, 22, 3, trimColor);
  }

  // Eyes facing aim angle
  const eyeOffX = Math.cos(p.facingAngle) * 3;
  px(ctx, -4 + eyeOffX, -17 + walkBob, 3, 4, p.isSuper ? '#0284c7' : '#0f172a');
  px(ctx, 2 + eyeOffX, -17 + walkBob, 3, 4, p.isSuper ? '#0284c7' : '#0f172a');

  // Sword / Attack Swing Arc
  const weaponDist = p.attackAnimTimer > 0 ? 24 : 14;
  const swingOffset =
    p.attackAnimTimer > 0
      ? (p.attackIsHeavy ? 1.4 : 1.0) * (1 - p.attackAnimTimer / 0.22) - 0.5
      : 0;
  const bladeAngle = p.facingAngle + swingOffset;

  ctx.save();
  ctx.rotate(bladeAngle);
  px(ctx, weaponDist - 4, -3, 18, 6, p.isSuper ? '#fef08a' : '#e2e8f0');
  px(ctx, weaponDist - 6, -5, 4, 10, '#f59e0b');
  ctx.restore();

  if (p.attackAnimTimer > 0) {
    ctx.strokeStyle = p.isSuper
      ? 'rgba(250, 204, 21, 0.9)'
      : p.attackIsHeavy
        ? 'rgba(249, 115, 22, 0.85)'
        : 'rgba(226, 232, 240, 0.75)';
    ctx.lineWidth = p.attackIsHeavy ? 8 : 4;
    ctx.beginPath();
    ctx.arc(
      0,
      -4,
      p.attackIsHeavy ? 54 : 38,
      p.facingAngle - 1.05,
      p.facingAngle + 1.05
    );
    ctx.stroke();
  }

  ctx.restore();
}

export function drawEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  time: number
): void {
  const x = e.x;
  const y = e.y - e.z;
  const flash = e.hitFlashTimer > 0;
  const koAlpha = e.state === 'ko' ? Math.max(0, e.koTimer / 0.35) : 1;

  ctx.save();
  ctx.globalAlpha = koAlpha;

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(e.x, e.y + e.radius * 0.75, e.radius * 0.85, e.radius * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  // Windup telegraph ring
  if (e.state === 'windup') {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius + 10 + Math.sin(time * 24) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(x, y);
  if (e.state === 'ko') {
    ctx.rotate((1 - koAlpha) * 1.4);
  }

  const bob = Math.sin(e.walkPhase) * 2;

  if (e.species === 'sans') {
    drawSansSprite(ctx, e, time, flash);
  } else if (e.species === 'zombie') {
    px(ctx, -10, -10 + bob, 20, 18, flash ? '#fff' : '#3b82f6');
    px(ctx, -9, -24 + bob, 18, 14, flash ? '#fff' : '#4ade80');
    px(ctx, -5, -18 + bob, 4, 4, '#14532d');
    px(ctx, 2, -18 + bob, 4, 4, '#14532d');
    // Outstretched zombie arms
    px(ctx, -16, -8 + bob, 6, 10, flash ? '#fff' : '#4ade80');
    px(ctx, 10, -8 + bob, 6, 10, flash ? '#fff' : '#4ade80');
  } else if (e.species === 'skeleton') {
    px(ctx, -9, -10 + bob, 18, 16, flash ? '#fff' : '#cbd5e1');
    px(ctx, -4, -6 + bob, 8, 10, '#334155');
    px(ctx, -9, -25 + bob, 18, 14, flash ? '#fff' : '#f8fafc');
    px(ctx, -6, -19 + bob, 4, 4, '#0f172a');
    px(ctx, 2, -19 + bob, 4, 4, '#0f172a');
    if (e.policy === 'ranged') {
      // Bow
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(10, -4, 11, -1.2, 1.2);
      ctx.stroke();
    }
  } else if (e.species === 'goat') {
    // Zombified Mountain Goat
    px(ctx, -14, -8 + bob, 28, 16, flash ? '#fff' : '#94a3b8');
    px(ctx, -10, -22 + bob, 20, 14, flash ? '#fff' : '#64748b');
    // Curved horns
    px(ctx, -16, -30 + bob, 6, 10, '#e2e8f0');
    px(ctx, 10, -30 + bob, 6, 10, '#e2e8f0');
    px(ctx, -5, -17 + bob, 4, 4, '#ef4444');
    px(ctx, 2, -17 + bob, 4, 4, '#ef4444');
  } else if (e.species === 'desert_zombie') {
    // Bandaged Desert Zombie
    px(ctx, -10, -10 + bob, 20, 18, flash ? '#fff' : '#d6b37c');
    px(ctx, -10, -4 + bob, 20, 4, '#a16207');
    px(ctx, -9, -24 + bob, 18, 14, flash ? '#fff' : '#e7cfa0');
    px(ctx, -5, -18 + bob, 4, 3, '#f59e0b');
    px(ctx, 2, -18 + bob, 4, 3, '#f59e0b');
  } else if (e.species === 'pig_zombie') {
    // Zombified Pig
    px(ctx, -11, -10 + bob, 22, 18, flash ? '#fff' : '#ec4899');
    px(ctx, -4, -10 + bob, 12, 12, '#84cc16'); // rotten half
    px(ctx, -10, -24 + bob, 20, 14, flash ? '#fff' : '#f472b6');
    px(ctx, -6, -15 + bob, 12, 6, '#fda4af'); // snout
    px(ctx, -12, -13 + bob, 4, 5, '#fef3c7'); // tusk
    px(ctx, 8, -13 + bob, 4, 5, '#fef3c7'); // tusk
  } else if (e.species === 'water_zombie') {
    // Water Zombie with Trident
    px(ctx, -10, -10 + bob, 20, 18, flash ? '#fff' : '#0d9488');
    px(ctx, -9, -24 + bob, 18, 14, flash ? '#fff' : '#2dd4bf');
    px(ctx, -5, -18 + bob, 3, 4, '#083344');
    px(ctx, 2, -18 + bob, 3, 4, '#083344');
    // Trident held on right
    px(ctx, 13, -24 + bob, 3, 34, '#38bdf8');
    px(ctx, 9, -28 + bob, 11, 3, '#bae6fd');
    px(ctx, 9, -34 + bob, 2, 7, '#bae6fd');
    px(ctx, 13.5, -36 + bob, 2, 9, '#bae6fd');
    px(ctx, 18, -34 + bob, 2, 7, '#bae6fd');
  } else if (e.species === 'magma_cube') {
    const s = e.radius;
    px(ctx, -s, -s + bob, s * 2, s * 2, flash ? '#fff' : '#450a0a');
    px(ctx, -s + 4, -s + 4 + bob, s * 2 - 8, s * 2 - 8, flash ? '#fff' : '#ea580c');
    px(ctx, -s * 0.55, -3 + bob, s * 0.38, s * 0.28, '#fef08a');
    px(ctx, s * 0.18, -3 + bob, s * 0.38, s * 0.28, '#fef08a');
  }

  // Enemy mini health bar if damaged (not boss, boss has top bar)
  if (e.species !== 'sans' && e.hp < e.maxHp && e.state !== 'ko') {
    const bw = 28;
    px(ctx, -bw / 2, -e.radius - 16, bw, 4, 'rgba(0,0,0,0.75)');
    px(ctx, -bw / 2, -e.radius - 16, bw * Math.max(0, e.hp / e.maxHp), 4, '#ef4444');
  }

  ctx.restore();
}

function drawSansSprite(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  time: number,
  flash: boolean
): void {
  const floatY = Math.sin(time * 4) * 3;
  // Pink slippers
  px(ctx, -14, 14 + floatY, 10, 6, '#f472b6');
  px(ctx, 4, 14 + floatY, 10, 6, '#f472b6');

  // Black shorts with white side stripes
  px(ctx, -14, 2 + floatY, 28, 12, '#0f172a');
  px(ctx, -14, 2 + floatY, 3, 12, '#f8fafc');
  px(ctx, 11, 2 + floatY, 3, 12, '#f8fafc');

  // Iconic Blue Hoodie with white interior shirt & hood fur
  px(ctx, -18, -18 + floatY, 36, 22, flash ? '#fde047' : '#2563eb');
  px(ctx, -6, -16 + floatY, 12, 18, '#f8fafc'); // white tee
  px(ctx, -16, -20 + floatY, 32, 5, '#e2e8f0'); // hood collar

  // White Skull Head
  px(ctx, -15, -44 + floatY, 30, 24, '#ffffff');
  px(ctx, -11, -24 + floatY, 22, 6, '#ffffff');
  // Eye sockets
  px(ctx, -10, -37 + floatY, 7, 7, '#000000');
  px(ctx, 3, -37 + floatY, 7, 7, '#000000');
  // Glowing Cyan Left Eye (Sans's right/viewer's right or iconic left eye)
  const eyePulse = 3 + Math.sin(time * 16) * 1.5;
  px(ctx, 4, -36 + floatY, 5, 5, '#38bdf8');
  ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.beginPath();
  ctx.arc(6.5, -33.5 + floatY, 7 + eyePulse, 0, Math.PI * 2);
  ctx.fill();

  // Nose & Grin
  px(ctx, -1.5, -30 + floatY, 3, 4, '#000000');
  px(ctx, -9, -25 + floatY, 18, 2, '#000000');
  for (let gx = -7; gx <= 7; gx += 4) {
    px(ctx, gx, -26 + floatY, 1, 4, '#000000');
  }
}

export function drawGasterBlaster(ctx: CanvasRenderingContext2D, gb: GasterBlaster, time: number): void {
  ctx.save();
  ctx.translate(gb.x, gb.y);
  ctx.rotate(gb.angle);

  if (gb.state === 'telegraph') {
    // Laser warning sight line
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(1400, 0);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (gb.state === 'firing') {
    const flicker = Math.sin(time * 40) * 4;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.fillRect(16, -(gb.width * 0.7 + flicker), 1400, (gb.width * 0.7 + flicker) * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(16, -(gb.width * 0.42), 1400, gb.width * 0.84);
  }

  // Pixel Gaster Blaster Dragon Skull
  px(ctx, -20, -18, 38, 36, '#f8fafc');
  px(ctx, 10, -12, 16, 24, '#e2e8f0');
  px(ctx, -6, -11, 9, 8, '#020617');
  px(ctx, -6, 3, 9, 8, '#020617');
  px(ctx, -3, -9, 4, 4, '#38bdf8');
  px(ctx, -3, 5, 4, 4, '#38bdf8');

  ctx.restore();
}

export function drawBoneHazard(ctx: CanvasRenderingContext2D, b: BoneWallHazard): void {
  ctx.save();
  px(ctx, b.x, b.y, b.w, b.h, b.color);
  px(ctx, b.x - 3, b.y - 3, 8, 8, b.color);
  px(ctx, b.x + b.w - 5, b.y + b.h - 5, 8, 8, b.color);
  ctx.restore();
}

export function drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileEntity): void {
  ctx.save();
  ctx.translate(proj.x, proj.y - proj.z);
  ctx.rotate(proj.angle);
  if (proj.kind === 'bone') {
    px(ctx, -10, -3, 20, 6, '#f8fafc');
    px(ctx, -11, -5, 4, 10, '#f8fafc');
    px(ctx, 7, -5, 4, 10, '#f8fafc');
  } else if (proj.kind === 'trident') {
    px(ctx, -14, -2, 26, 4, '#38bdf8');
    px(ctx, 10, -6, 6, 12, '#e0f2fe');
  } else if (proj.kind === 'super_wave') {
    px(ctx, -10, -10, 20, 20, '#facc15');
    px(ctx, -6, -6, 12, 12, '#fef9c3');
  } else {
    ctx.fillStyle = proj.color;
    ctx.beginPath();
    ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawPickup(ctx: CanvasRenderingContext2D, p: WorldPickup, time: number): void {
  const bob = Math.sin(time * 5 + p.bobPhase) * 4;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.kind === 'shard') {
    px(ctx, -6, -8, 12, 16, '#a78bfa');
    px(ctx, -3, -5, 6, 10, '#ddd6fe');
  } else if (p.kind === 'energy_orb') {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, -3, -3, 6, 6, '#e0f2fe');
  } else if (p.kind === 'powerup' && p.powerUpType) {
    const info = POWERUP_INFO[p.powerUpType];
    ctx.fillStyle = `${info.color}33`;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, -9, -9, 18, 18, info.color);
    px(ctx, -5, -5, 10, 10, '#ffffff');
  }
  ctx.restore();
}

export function drawWorldInteractable(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: 'shrine' | 'portal' | 'forge',
  emeraldName: string | null,
  time: number
): void {
  ctx.save();
  ctx.translate(x, y);
  const pulse = Math.sin(time * 4) * 5;

  if (kind === 'shrine') {
    const color = emeraldName ? EMERALD_COLORS[emeraldName] ?? '#10B981' : '#10B981';
    ctx.fillStyle = `${color}28`;
    ctx.beginPath();
    ctx.arc(0, 0, 42 + pulse, 0, Math.PI * 2);
    ctx.fill();
    px(ctx, -20, -10, 40, 26, '#334155');
    px(ctx, -14, -22, 28, 14, '#475569');
    // Floating Chaos Emerald crystal above shrine
    ctx.save();
    ctx.translate(0, -34 + Math.sin(time * 3.5) * 4);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(13, 0);
    ctx.lineTo(0, 14);
    ctx.lineTo(-13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  } else if (kind === 'forge') {
    px(ctx, -22, -12, 44, 24, '#78350f');
    px(ctx, -16, -20, 32, 12, '#f59e0b');
    px(ctx, -8, -16, 16, 6, '#fef08a');
  } else if (kind === 'portal') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -12, 26 + pulse * 0.4, 34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fill();
  }
  ctx.restore();
}
