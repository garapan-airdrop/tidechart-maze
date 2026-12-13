// Juice: bubbles, bell rings, floating score text, screen shake, victory confetti.
// All positions are in maze-cell coordinates; the renderer converts to pixels.

export function freshJuice() {
  return { particles: [], floaters: [], rings: [], shake: 0, flashRed: 0, ambient: [] };
}

// Drifting plankton motes that always float over the reef.
export function seedAmbientPlankton(juice, maze, count = 46) {
  juice.ambient = Array.from({ length: count }, () => ({
    x: Math.random() * maze.w,
    y: Math.random() * maze.h,
    r: 0.02 + Math.random() * 0.05,
    drift: 0.10 + Math.random() * 0.25,
    phase: Math.random() * 6.28,
  }));
}

export function burstBubbles(juice, x, y, count, colour = '#bff3ff', spread = 1.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * 6.28;
    const speed = (0.4 + Math.random()) * spread;
    juice.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.9,
      r: 0.05 + Math.random() * 0.11,
      life: 0, ttl: 0.7 + Math.random() * 0.9,
      colour,
    });
  }
}

export function wakeRipple(juice, x, y) {
  juice.rings.push({ x, y, born: 0, ttl: 0.85, maxR: 0.55, colour: 'rgba(200,245,255,', width: 2 });
}

export function bellRingWave(juice, x, y) {
  for (let i = 0; i < 3; i++)
    juice.rings.push({ x, y, born: -i * 0.16, ttl: 1.15, maxR: 2.4, colour: 'rgba(255,205,80,', width: 3 });
}

export function floatingText(juice, x, y, text, colour = '#ffe9a8', size = 0.52) {
  juice.floaters.push({ x, y, text, colour, size, life: 0, ttl: 1.5 });
}

export function crabHitShake(juice) {
  juice.shake = 0.34;
  juice.flashRed = 0.55;
}

export function victoryBubbleConfetti(juice, maze) {
  const colours = ['#ffd166', '#7bf1d3', '#ff8fa3', '#bff3ff', '#f9f871'];
  for (let i = 0; i < 130; i++) {
    juice.particles.push({
      x: Math.random() * maze.w,
      y: maze.h + Math.random() * 3,
      vx: (Math.random() - 0.5) * 0.7,
      vy: -(1.2 + Math.random() * 2.2),
      r: 0.06 + Math.random() * 0.15,
      life: 0, ttl: 2.6 + Math.random() * 2.4,
      colour: colours[i % colours.length],
    });
  }
}

export function tickJuice(juice, dt, nowSeconds) {
  juice.shake = Math.max(0, juice.shake - dt * 1.4);
  juice.flashRed = Math.max(0, juice.flashRed - dt * 1.6);
  for (const p of juice.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy -= dt * 0.55; // bubbles rise
    p.vx *= 1 - dt * 1.4;
  }
  juice.particles = juice.particles.filter((p) => p.life < p.ttl);
  for (const f of juice.floaters) { f.life += dt; f.y -= dt * 0.85; }
  juice.floaters = juice.floaters.filter((f) => f.life < f.ttl);
  for (const r of juice.rings) r.born += dt;
  juice.rings = juice.rings.filter((r) => r.born < r.ttl);
  for (const mote of juice.ambient) {
    mote.x += Math.sin(nowSeconds * 0.4 + mote.phase) * mote.drift * dt;
    mote.y -= mote.drift * 0.55 * dt;
    if (mote.y < -0.3) mote.y += 24;
  }
}

// Current shake offset in pixels, decaying with a fast jitter.
export function shakeOffset(juice, nowSeconds) {
  if (juice.shake <= 0) return { x: 0, y: 0 };
  const mag = juice.shake * 22;
  return {
    x: Math.sin(nowSeconds * 91) * mag,
    y: Math.cos(nowSeconds * 113) * mag * 0.7,
  };
}
