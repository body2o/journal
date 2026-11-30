// ============================================================
// THEME EFFECTS ENGINE — ultra-realistic
// ============================================================
(function() {
  const canvas = document.getElementById('theme-fx-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let animId = null, particles = [], frameCount = 0, time = 0, gustPhase = 0;
  let mouseX = -9999, mouseY = -9999;
  document.addEventListener('mousemove', function(e) { mouseX = e.clientX; mouseY = e.clientY; });
  document.addEventListener('mouseleave', function() { mouseX = -9999; mouseY = -9999; });

  function applyCursorForce(p, attraction, maxDist) {
    if (mouseX < -1000 || mouseY < -1000) return;
    const dx = mouseX - p.x, dy = mouseY - p.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    if (dist < maxDist) {
      const force = attraction * Math.pow(1 - dist / maxDist, 1.5);
      p.vx += (dx / dist) * force;
      p.vy += (dy / dist) * force;
    }
  }

  function resize() {
    canvas.width = window.innerWidth || document.documentElement.clientWidth || 800;
    canvas.height = window.innerHeight || document.documentElement.clientHeight || 600;
  }
  window.addEventListener('resize', () => { resize(); const m = particles.filter(p => p.type === 'matrix'); if (m.length) { const c = m[0].color; particles = particles.filter(p => p.type !== 'matrix'); fxMatrix(c); } });
  resize();

  function withAlpha(color, a) {
    a = Math.max(0, Math.min(1, a));
    if (!color) return 'rgba(255,255,255,' + a.toFixed(3) + ')';
    if (color.startsWith('rgba(')) return color.replace(/,\s*[\d.]+\)$/, ',' + a.toFixed(3) + ')');
    if (color.startsWith('rgb(')) return color.replace('rgb(', 'rgba(').replace(')', ',' + a.toFixed(3) + ')');
    if (color.startsWith('#') && color.length >= 7) return color.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0');
    return color;
  }
  function toRgba(c, a) { return withAlpha(c, a); }

  function stopFx() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles = []; frameCount = 0; time = 0;
    canvas.style.opacity = '0';
    document.body.className = document.body.className.split(' ').filter(c => !c.startsWith('theme-')).join(' ');
  }

  // ── STARS — 4 depth layers, color temperature, magnitude twinkle, lens flare spikes ──
  function fxStars(count, color, speed, size) {
    for (let i = 0; i < count; i++) {
      const depth = 0.1 + Math.random() * 0.9;
      const magnitude = Math.random();
      const isHot = Math.random() < 0.3;
      const starColor = isHot ? '#aaccff' : color;
      particles.push({
        type: 'star', x: Math.random() * canvas.width * 1.1 - canvas.width * 0.05,
        y: Math.random() * canvas.height * 1.1 - canvas.height * 0.05,
        r: magnitude * magnitude * size * 2.2 + 0.15,
        vx: (Math.random() - 0.5) * speed * (0.2 + depth * 0.6),
        vy: (Math.random() - 0.5) * speed * (0.2 + depth * 0.6),
        base_a: 0.08 + magnitude * 0.85,
        tw: Math.random() * 6.283, twS: 0.003 + (1 - magnitude) * 0.045,
        color: starColor, glowColor: isHot ? '#ddeeff' : color,
        hasSpike: magnitude > 0.7 && depth > 0.4,
        bloomR: magnitude > 0.75 ? magnitude * size * 6 : 0,
        depth
      });
    }
  }

  // ── SHOOTING STARS — physics debris, atmospheric glow, variable speed ──
  function fxShootingStars(count, color) {
    for (let i = 0; i < count; i++) {
      const debris = [];
      for (let d = 0; d < 8 + Math.floor(Math.random() * 12); d++) {
        debris.push({ x: 0, y: 0, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2, life: 0.4 + Math.random() * 0.6, decay: 0.008 + Math.random() * 0.02, r: 0.2 + Math.random() * 0.8 });
      }
      particles.push({
        type: 'shoot', x: Math.random() * canvas.width, y: Math.random() * canvas.height * 0.4,
        len: 100 + Math.random() * 250, speed: 6 + Math.random() * 16,
        alpha: 0, life: 0, waitFrames: 300 + Math.floor(Math.random() * 400),
        angle: 1.0 + Math.random() * 0.8, color,
        sparks: [], debris, debrisEmit: 0, trailPoints: []
      });
    }
  }

  // ── SAKURA petals — 5-petal shape, curvature, ground accumulation, wind eddies ──
  function fxSakura(count) {
    const COLORS = ['#f9a8d4','#f472b6','#fbcfe8','#fce7f3','#ec4899','#fda4af','#e879b0'];
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'sakura', x: Math.random() * canvas.width * 1.4 - canvas.width * 0.2,
        y: -20 - Math.random() * canvas.height * 1.2, size: 5 + Math.random() * 16,
        vy: 0.15 + Math.random() * 1.1, vx: (Math.random() - 0.5) * 0.35,
        rot: Math.random() * 6.283, rotV: (Math.random() - 0.5) * 0.05,
        rotX: Math.random() * 6.283, rotXV: (Math.random() - 0.3) * 0.03,
        rotY: Math.random() * 6.283, rotYV: (Math.random() - 0.3) * 0.02,
        tilt: 0.2 + Math.random() * 0.8, sw: Math.random() * 6.283,
        swS: 0.004 + Math.random() * 0.018, alpha: 0.4 + Math.random() * 0.5,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        curl: Math.random() * 0.5 + 0.1, veinOffset: Math.random() * 0.3,
        grounded: false, groundY: 0, groundX: 0
      });
    }
  }

  // ── MATRIX rain ──
  function fxMatrix(color) {
    const CHARS = '01アイウエオカキクケコサシスセソタ▲△▽◆□●ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ';
    const cols = Math.floor(canvas.width / 14);
    for (let i = 0; i < cols; i++) particles.push({
      type: 'matrix', col: i, drop: Math.floor(Math.random() * -(canvas.height / 14)),
      speed: 0.15 + Math.random() * 0.65, color, chars: CHARS,
      bright: Math.random() < 0.12, leadGlow: Math.random() < 0.08
    });
  }

  // ── EMBERS with heat haze turbulence, temperature color, pop sparks ──
  function fxEmbers(count, color) {
    for (let i = 0; i < count; i++) {
      const size = 0.5 + Math.random() * 3.2;
      particles.push({
        type: 'ember', x: Math.random() * canvas.width * 1.3 - canvas.width * 0.15,
        y: canvas.height + Math.random() * 80, r: size,
        vy: -(0.2 + Math.random() * 1.6), vx: (Math.random() - 0.5) * 0.6,
        life: 0.3 + Math.random() * 0.7, decay: 0.0008 + Math.random() * 0.003,
        sw: Math.random() * 6.283, swS: 0.01 + Math.random() * 0.035,
        turbulenceX: 0, turbulenceY: 0, color,
        coreColor: '#ffffff', tempPhase: Math.random() * 6.283,
        popTimer: 40 + Math.floor(Math.random() * 120), popCount: 0
      });
    }
  }

  // ── DEEP OCEAN bubbles — iridescent thin-film, caustics, specular ──
  function fxBubbles(count, color) {
    for (let i = 0; i < count; i++) {
      const r = 25 + Math.random() * 150;
      const hue = 190 + Math.random() * 40;
      particles.push({
        type: 'bubble', x: Math.random() * canvas.width, y: Math.random() * canvas.height, r,
        vx: (Math.random() - 0.5) * 0.06, vy: (Math.random() - 0.5) * 0.05,
        base_a: 0.02 + Math.random() * 0.06, pulse: Math.random() * 6.283,
        pulseS: 0.001 + Math.random() * 0.008, color,
        phase: Math.random() * 6.283, iridescentHue: hue,
        causticPhase: Math.random() * 6.283
      });
    }
  }

  // ── RISING BUBBLES — spiraling, size wobble, expand-as-rise ──
  function fxRisingBubbles(count, color) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'risingBubble', x: Math.random() * canvas.width,
        y: canvas.height + Math.random() * canvas.height * 0.5, r: 1.2 + Math.random() * 9,
        vy: -(0.08 + Math.random() * 0.7), vx: (Math.random() - 0.5) * 0.15,
        sw: Math.random() * 6.283, swS: 0.005 + Math.random() * 0.035,
        wobble: 0.1 + Math.random() * 0.8, alpha: 0.05 + Math.random() * 0.4,
        spiralPhase: Math.random() * 6.283, spiralSpeed: 0.015 + Math.random() * 0.04,
        baseR: 0, sizePhase: Math.random() * 6.283
      });
    }
  }

  // ── SAND — saltation + suspension, wind gradient, ripples ―─
  function fxSand(count, color) {
    for (let i = 0; i < count; i++) {
      const mode = Math.random();
      const isSaltation = mode > 0.65;
      particles.push({
        type: 'sand', x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        r: 0.2 + Math.random() * (isSaltation ? 2.8 : 1.4),
        baseVx: 0.1 + Math.random() * (isSaltation ? 1.5 : 0.7), vx: 0,
        vy: isSaltation ? -(0.3 + Math.random() * 0.7) : (Math.random() - 0.5) * 0.15,
        alpha: 0.03 + Math.random() * 0.35, color, gustPhase: Math.random() * 6.283,
        mode: isSaltation ? 'saltation' : 'suspension', bounce: 0,
        windGradientY: Math.random(), ripplePhase: Math.random() * 6.283
      });
    }
  }

  // ── GRID with 3D wave propagation ──
  function fxGrid(color) { particles.push({ type: 'grid', t: 0, color }); }

  // ── NEBULA wisps with organic flow and embedded stars ──
  function fxNebulaWisps(count) {
    const COLS = ['#a78bfa','#e879f9','#818cf8','#c4b5fd','#f0abfc','#d8b4fe'];
    for (let i = 0; i < count; i++) {
      const r = 80 + Math.random() * 300;
      particles.push({
        type: 'nebulaWisp', x: Math.random() * canvas.width, y: Math.random() * canvas.height, r,
        vx: (Math.random() - 0.5) * 0.04, vy: (Math.random() - 0.5) * 0.04,
        pulse: Math.random() * 6.283, pulseS: 0.0005 + Math.random() * 0.004,
        base_a: 0.01 + Math.random() * 0.05, color: COLS[Math.floor(Math.random() * COLS.length)],
        flowPhase: Math.random() * 6.283, flowSpeed: 0.003 + Math.random() * 0.008,
        distortX: Math.random() * 30, distortY: Math.random() * 30
      });
    }
  }

  // ── LIGHTNING with deep branch recursion, glow, cloud flash ──
  function fxLightning(color) {
    particles.push({
      type: 'lightning', color, timer: 0, interval: 80 + Math.random() * 250,
      segments: [], life: 0, maxLife: 14, flashAlpha: 0, coronaAlpha: 0
    });
  }

  function buildLightning(color) {
    const segs = [];
    let x = 50 + Math.random() * (canvas.width - 100), y = -20;
    let prevDir = 0;
    while (y < canvas.height * 0.55) {
      const dir = prevDir + (Math.random() - 0.5) * 0.8;
      const nx = x + Math.sin(dir) * (40 + Math.random() * 80);
      const ny = y + 15 + Math.random() * 60;
      prevDir = dir * 0.5 + (Math.random() - 0.5) * 0.3;
      segs.push({ x1: x, y1: y, x2: nx, y2: ny });
      if (Math.random() < 0.3 && segs.length > 2) {
        const branches = 1 + Math.floor(Math.random() * 2);
        for (let b = 0; b < branches; b++) {
          const bx = x + (Math.random() - 0.5) * 70;
          const by = y + 5 + Math.random() * 35;
          segs.push({ x1: x, y1: y, x2: bx, y2: by, sub: true });
          if (Math.random() < 0.35) {
            const cx = bx + (Math.random() - 0.5) * 45;
            const cy = by + 3 + Math.random() * 25;
            segs.push({ x1: bx, y1: by, x2: cx, y2: cy, sub: true, sub2: true });
            if (Math.random() < 0.3) {
              const dx = cx + (Math.random() - 0.5) * 25;
              const dy = cy + 2 + Math.random() * 15;
              segs.push({ x1: cx, y1: cy, x2: dx, y2: dy, sub: true, sub2: true });
            }
          }
        }
      }
      x = nx; y = ny;
    }
    return segs;
  }

  // ── SNOW falling with sway and melt ──
  function fxSnow(count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'snow', x: Math.random() * canvas.width * 1.2 - canvas.width * 0.1,
        y: Math.random() * canvas.height * -1, r: 0.5 + Math.random() * 2.5,
        vy: 0.2 + Math.random() * 0.9, vx: (Math.random() - 0.5) * 0.08,
        sw: Math.random() * 6.283, swS: 0.005 + Math.random() * 0.025,
        alpha: 0.15 + Math.random() * 0.6, color: '#ffffff',
        melt: 0, wobble: 0.1 + Math.random() * 0.3
      });
    }
  }

  // ── FIREFLIES erratic glowing ──
  function fxFireflies(count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'firefly', x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        r: 1 + Math.random() * 2.5, vx: (Math.random() - 0.5) * 0.15, vy: (Math.random() - 0.5) * 0.15,
        alpha: 0, pulse: Math.random() * 6.283, pulseS: 0.008 + Math.random() * 0.025,
        targetX: Math.random() * canvas.width, targetY: Math.random() * canvas.height,
        wanderTimer: 0, wanderInterval: 60 + Math.floor(Math.random() * 120),
        color: Math.random() < 0.5 ? '#ffee88' : '#aaffaa',
        twinklePhase: Math.random() * 6.283
      });
    }
  }

  // ── RAIN streaks falling ──
  function fxRain(count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'rain', x: Math.random() * canvas.width, y: Math.random() * canvas.height * -1,
        len: 8 + Math.random() * 20, speed: 8 + Math.random() * 12,
        alpha: 0.08 + Math.random() * 0.2, color: '#88bbff',
        windOffset: (Math.random() - 0.2) * 0.25
      });
    }
  }

  // ── FOG mist rising from ground ──
  function fxFog(count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'fog', x: Math.random() * canvas.width, y: canvas.height * (0.7 + Math.random() * 0.3),
        r: 60 + Math.random() * 200, vx: (Math.random() - 0.5) * 0.04,
        vy: -(0.02 + Math.random() * 0.06), pulse: Math.random() * 6.283,
        pulseS: 0.001 + Math.random() * 0.004, base_a: 0.01 + Math.random() * 0.035,
        color: Math.random() < 0.5 ? '#c8c0d0' : '#b8b0c0',
        drift: Math.random() * 6.283
      });
    }
  }

  // ── STEAM with vortex rotation ──
  function fxSteam(count) {
    for (let i = 0; i < count; i++) {
      particles.push({
        type: 'steam', x: canvas.width * (0.1 + Math.random() * 0.8),
        y: canvas.height + Math.random() * 80, r: 10 + Math.random() * 70,
        vy: -(0.1 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 0.25,
        sw: Math.random() * 6.283, swS: 0.002 + Math.random() * 0.012,
        life: 0.3 + Math.random() * 0.7, decay: 0.0005 + Math.random() * 0.002,
        base_a: 0.03 + Math.random() * 0.1, turbulenceX: 0, turbulenceY: 0,
        color: '#c8a060', vortex: Math.random() * 0.5 + 0.1
      });
    }
  }

  // ── DRAW LOOP ──
  let lastFrameTs = 0;
  function draw(ts) {
    if (document.hidden) { animId = requestAnimationFrame(draw); return; }
    if (ts && lastFrameTs && ts - lastFrameTs < 32) { animId = requestAnimationFrame(draw); return; }
    lastFrameTs = ts || performance.now();
    frameCount++; time += 0.02; gustPhase += 0.012;
    const hasMatrix = particles.some(p => p.type === 'matrix');
    const hasLightning = particles.some(p => p.type === 'lightning');
    let flashAlpha = 0; let coronaAlpha = 0;
    if (hasLightning) {
      const bolt = particles.find(p => p.type === 'lightning');
      if (bolt) { flashAlpha = bolt.flashAlpha || 0; coronaAlpha = bolt.coronaAlpha || 0; }
    }

    if (hasMatrix) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    if (flashAlpha > 0.01) {
      ctx.fillStyle = 'rgba(255,255,255,' + (flashAlpha * 0.15).toFixed(3) + ')';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    for (let pi = particles.length - 1; pi >= 0; pi--) {
      const p = particles[pi];
      if (p.type === 'star') {
        applyCursorForce(p, 0.0006, 180);
        p.x += p.vx; p.y += p.vy; p.tw += p.twS;
        const w = canvas.width + 40, h = canvas.height + 40;
        if (p.x < -20) p.x = w; else if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h; else if (p.y > h + 20) p.y = -20;
        const tw = Math.sin(p.tw) * 0.6 + 0.4;
        const alpha = p.base_a * (0.15 + 0.85 * tw);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, 6.283);
        ctx.fillStyle = withAlpha(p.color, alpha); ctx.fill();
        if (p.bloomR > 0.5) {
          const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, p.bloomR);
          gr.addColorStop(0, withAlpha(p.glowColor, alpha * 0.12));
          gr.addColorStop(1, withAlpha(p.glowColor, 0));
          ctx.beginPath(); ctx.arc(0, 0, p.bloomR, 0, 6.283);
          ctx.fillStyle = gr; ctx.fill();
        }
        if (p.hasSpike) {
          ctx.globalAlpha = alpha * 0.25;
          ctx.strokeStyle = withAlpha('#aaccff', alpha * 0.15);
          ctx.lineWidth = 0.4;
          for (let si = 0; si < 4; si++) {
            const sa = (si / 4) * 6.283 + time * 0.008;
            ctx.beginPath(); ctx.moveTo(Math.cos(sa) * p.r * 1.8, Math.sin(sa) * p.r * 1.8);
            ctx.lineTo(Math.cos(sa) * p.r * 5, Math.sin(sa) * p.r * 5); ctx.stroke();
          }
        }
        ctx.restore();

      } else if (p.type === 'shoot') {
        if (p.life === 0) {
          p.waitFrames--;
          if (p.waitFrames <= 0) { p.life = 1; p.alpha = 0; p.sparks = []; p.debrisEmit = 0; p.trailPoints = []; }
        } else if (p.life === 1) {
          p.alpha = Math.min(1, p.alpha + 0.04);
          const spdMod = 0.7 + 0.3 * (1 - p.alpha);
          p.x += Math.cos(p.angle) * p.speed * spdMod;
          p.y += Math.sin(p.angle) * p.speed * spdMod;
          p.trailPoints.push({ x: p.x, y: p.y, alpha: 1 });
          if (p.trailPoints.length > 20) p.trailPoints.shift();
          p.trailPoints.forEach((tp, idx) => {
            tp.alpha -= 0.04;
            if (tp.alpha > 0) {
              ctx.beginPath(); ctx.arc(tp.x, tp.y, 0.6 * tp.alpha, 0, 6.283);
              ctx.fillStyle = withAlpha(p.color, tp.alpha * p.alpha * 0.2); ctx.fill();
            }
          });
          p.debrisEmit++;
          if (p.debrisEmit % 3 === 0) {
            p.sparks.push({ x: p.x + (Math.random() - 0.5) * 6, y: p.y + (Math.random() - 0.5) * 6, life: 1, decay: 0.02 + Math.random() * 0.06, r: 0.3 + Math.random() * 1.2, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5 });
          }
          p.sparks = p.sparks.filter(s => { s.x += s.vx; s.y += s.vy; s.vx *= 0.96; s.vy += 0.01; s.life -= s.decay; return s.life > 0; });
          p.sparks.forEach(s => {
            ctx.beginPath(); ctx.arc(s.x, s.y, s.r * s.life, 0, 6.283);
            ctx.fillStyle = withAlpha(p.color, s.life * p.alpha * 0.35); ctx.fill();
          });
          const tx = p.x - Math.cos(p.angle) * p.len;
          const ty = p.y - Math.sin(p.angle) * p.len;
          const grad = ctx.createLinearGradient(tx, ty, p.x, p.y);
          grad.addColorStop(0, withAlpha(p.color, 0));
          grad.addColorStop(0.2, withAlpha(p.color, p.alpha * 0.05));
          grad.addColorStop(0.5, withAlpha(p.color, p.alpha * 0.25));
          grad.addColorStop(0.8, withAlpha(p.color, p.alpha * 0.6));
          grad.addColorStop(1, withAlpha('#ffffff', p.alpha * 0.85));
          ctx.save();
          ctx.shadowColor = p.color; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = grad; ctx.lineWidth = 1.8; ctx.stroke();
          ctx.shadowBlur = 0; ctx.restore();
          const headGr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 6 + p.alpha * 3);
          headGr.addColorStop(0, withAlpha('#ffffff', p.alpha * 0.7));
          headGr.addColorStop(0.3, withAlpha(p.color, p.alpha * 0.4));
          headGr.addColorStop(1, withAlpha(p.color, 0));
          ctx.beginPath(); ctx.arc(p.x, p.y, 6 + p.alpha * 3, 0, 6.283);
          ctx.fillStyle = headGr; ctx.fill();
          if (p.x > canvas.width + 100 || p.y > canvas.height + 100) {
            p.life = 0; p.x = Math.random() * canvas.width; p.y = Math.random() * canvas.height * 0.4;
            p.waitFrames = 250 + Math.floor(Math.random() * 500); p.alpha = 0; p.sparks = []; p.trailPoints = [];
          }
        }

      } else if (p.type === 'sakura') {
        applyCursorForce(p, -0.0008, 160);
        p.sw += p.swS; p.rot += p.rotV; p.rotX += p.rotXV; p.rotY += p.rotYV;
        const gust = Math.sin(gustPhase * 0.7 + p.sw * 0.4) * 0.8 + 0.7;
        const microGust = Math.sin(time * 2.3 + p.sw * 1.7) * 0.2;
        p.vx += (Math.random() - 0.5) * 0.006;
        p.vy += (Math.random() - 0.5) * 0.003;
        p.vx = Math.max(-0.6, Math.min(0.6, p.vx));
        p.vy = Math.max(0.05, Math.min(1.5, p.vy));
        p.x += (p.vx + microGust) * gust + Math.sin(p.sw) * 0.5;
        p.y += p.vy * (0.5 + 0.5 * gust);
        if (p.y > canvas.height + 50) {
          p.y = -30 - Math.random() * 80; p.x = Math.random() * canvas.width * 1.4 - canvas.width * 0.2;
          p.vx = (Math.random() - 0.5) * 0.35; p.vy = 0.15 + Math.random() * 1.1;
          p.grounded = false;
        }
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        const viewScale = 0.5 + 0.5 * Math.abs(Math.cos(p.rotX));
        const viewScaleY = 0.4 + 0.6 * Math.abs(Math.cos(p.rotY));
        ctx.globalAlpha = p.alpha * viewScale;
        ctx.scale(viewScale, viewScaleY);
        const s = p.size; ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * 6.283 - 0.3;
          const petalLen = s * (0.5 + p.curl * 0.2);
          const petalW = s * 0.22;
          ctx.ellipse(Math.cos(ang) * petalLen * 0.5, Math.sin(ang) * petalLen * 0.5, petalLen * 0.5, petalW, ang, 0, 6.283);
        }
        ctx.fillStyle = p.color; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, s * 0.13, 0, 6.283);
        ctx.fillStyle = '#fce7f3'; ctx.fill();
        ctx.restore();

      } else if (p.type === 'matrix') {
        const ch = p.chars[Math.floor(Math.random() * p.chars.length)];
        const y = Math.floor(p.drop) * 14;
        if (p.leadGlow) {
          ctx.save();
          ctx.shadowColor = p.color; ctx.shadowBlur = 8;
          ctx.font = 'bold 14px "JetBrains Mono", monospace';
          ctx.fillStyle = '#ffffff'; ctx.fillText(ch, p.col * 14, y);
          ctx.restore();
        } else {
          ctx.font = 'bold 13px "JetBrains Mono", monospace';
          ctx.fillStyle = p.bright ? '#aaffaa' : '#335533'; ctx.fillText(ch, p.col * 14, y);
        }
        if (p.drop > 2) {
          ctx.fillStyle = p.bright ? p.color : '#224422';
          ctx.font = '13px "JetBrains Mono", monospace';
          ctx.fillText(p.chars[Math.floor(Math.random() * p.chars.length)], p.col * 14, y - 14);
        }
        p.drop += p.speed;
        if (y > canvas.height && Math.random() > 0.975) p.drop = 0;

      } else if (p.type === 'ember') {
        applyCursorForce(p, 0.0012, 170);
        p.sw += p.swS; p.tempPhase += 0.02;
        const noise1 = Math.sin(gustPhase * 0.35 + p.sw * 0.8) * 0.5 + Math.sin(time * 2.5 + p.sw * 0.4) * 0.2;
        const noise2 = Math.cos(gustPhase * 0.28 + p.sw * 1.3) * 0.4 + Math.sin(time * 1.8 + p.sw * 1.1) * 0.15;
        p.turbulenceX = noise1;
        p.turbulenceY = noise2 * 0.5 + 0.1 * Math.sin(p.tempPhase);
        const vyGust = Math.sin(gustPhase * 0.5 + p.sw * 0.3) * 0.15 + 0.5;
        p.x += p.vx + Math.sin(p.sw) * 0.2 + p.turbulenceX * 0.6;
        p.y += p.vy * vyGust * 0.5 + p.turbulenceY;
        p.life -= p.decay;
        if (p.life <= 0) {
          if (p.isSpark) { particles.splice(pi, 1); continue; }
          p.x = Math.random() * canvas.width; p.y = canvas.height + 10; p.life = 0.3 + Math.random() * 0.7; p.popCount = 0;
        }
        const a = Math.max(0, p.life);
        const tempColor = p.tempPhase > 3 ? '#ffcc88' : p.color;
        const glowRadius = p.r * (4 + 0.5 * Math.sin(p.tempPhase));
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowRadius);
        gr.addColorStop(0, toRgba('#ffffff', a * 0.9));
        gr.addColorStop(0.08, toRgba('#ffeecc', a * 0.7));
        gr.addColorStop(0.2, toRgba(tempColor, a * 0.65));
        gr.addColorStop(0.5, toRgba(tempColor, a * 0.2));
        gr.addColorStop(1, toRgba(tempColor, 0));
        ctx.beginPath(); ctx.arc(p.x, p.y, glowRadius, 0, 6.283);
        ctx.fillStyle = gr; ctx.fill();
        p.popTimer--;
        if (!p.isSpark && p.popTimer <= 0 && p.popCount < 3) {
          p.popTimer = 60 + Math.floor(Math.random() * 100); p.popCount++;
          for (let sp = 0; sp < 3 + Math.floor(Math.random() * 4); sp++) {
            const sa = Math.random() * 6.283;
            const sd = 0.5 + Math.random() * 2;
            particles.push({
              type: 'ember', isSpark: true, x: p.x, y: p.y, r: p.r * 0.3,
              vy: Math.cos(sa) * sd * 0.3 - 0.3, vx: Math.sin(sa) * sd * 0.3,
              life: 0.1 + Math.random() * 0.2, decay: 0.02 + Math.random() * 0.03,
              sw: Math.random() * 6.283, swS: 0.01 + Math.random() * 0.02,
              turbulenceX: 0, turbulenceY: 0, color: tempColor,
              coreColor: '#ffffff', tempPhase: Math.random() * 6.283,
              popTimer: 999, popCount: 99
            });
          }
        }

      } else if (p.type === 'bubble') {
        applyCursorForce(p, -0.00025, 250);
        p.x += p.vx; p.y += p.vy; p.pulse += p.pulseS; p.phase += 0.008; p.causticPhase += 0.006;
        if (p.x < -p.r - 10) p.x = canvas.width + p.r; else if (p.x > canvas.width + p.r + 10) p.x = -p.r;
        if (p.y < -p.r - 10) p.y = canvas.height + p.r; else if (p.y > canvas.height + p.r + 10) p.y = -p.r;
        const a = p.base_a * (0.5 + 0.5 * Math.sin(p.pulse));
        const iridA = 0.3 + 0.3 * Math.sin(p.phase * 2);
        const iridColor = 'hsla(' + p.iridescentHue + ', 70%, 60%, ' + (a * iridA * 0.5).toFixed(3) + ')';
        ctx.save();
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        const gr = ctx.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.35, 0, p.x, p.y, p.r);
        gr.addColorStop(0, withAlpha('#ffffff', a * 0.7));
        gr.addColorStop(0.12, withAlpha(p.color, a * 0.55));
        gr.addColorStop(0.35, withAlpha(p.color, a * 0.25));
        gr.addColorStop(0.6, withAlpha(p.color, a * 0.08));
        gr.addColorStop(0.85, iridColor);
        gr.addColorStop(1, withAlpha(p.color, 0));
        ctx.fillStyle = gr; ctx.fill();
        const hlX = p.x - p.r * 0.3, hlY = p.y - p.r * 0.3;
        const hlGr = ctx.createRadialGradient(hlX, hlY, 0, hlX, hlY, p.r * 0.35);
        hlGr.addColorStop(0, withAlpha('#ffffff', a * 0.45));
        hlGr.addColorStop(0.3, withAlpha('#ffffff', a * 0.15));
        hlGr.addColorStop(1, withAlpha('#ffffff', 0));
        ctx.beginPath(); ctx.arc(hlX, hlY, p.r * 0.35, 0, 6.283);
        ctx.fillStyle = hlGr; ctx.fill();
        ctx.restore();

      } else if (p.type === 'risingBubble') {
        applyCursorForce(p, 0.0005, 150);
        p.sw += p.swS; p.spiralPhase += p.spiralSpeed;
        const rOsc = 1 + 0.15 * Math.sin(p.sizePhase += 0.01);
        const currentR = p.r * rOsc;
        p.x += p.vx + Math.sin(p.sw) * p.wobble + Math.sin(p.spiralPhase) * 0.25 * p.wobble;
        p.y += p.vy + Math.cos(p.spiralPhase * 0.7) * 0.08;
        if (p.y < -currentR * 2) { p.y = canvas.height + currentR; p.x = Math.random() * canvas.width; }
        const a = p.alpha * (0.4 + 0.6 * Math.abs(Math.sin(p.sw)));
        ctx.save();
        ctx.beginPath(); ctx.arc(p.x, p.y, currentR, 0, 6.283);
        ctx.strokeStyle = withAlpha(p.color, a * 0.7); ctx.lineWidth = 0.8; ctx.stroke();
        const hlX2 = p.x - currentR * 0.35, hlY2 = p.y - currentR * 0.35;
        const hlGr2 = ctx.createRadialGradient(hlX2, hlY2, 0, hlX2, hlY2, currentR * 0.35);
        hlGr2.addColorStop(0, withAlpha('#ffffff', a * 0.5));
        hlGr2.addColorStop(0.5, withAlpha('#ffffff', a * 0.12));
        hlGr2.addColorStop(1, withAlpha('#ffffff', 0));
        ctx.beginPath(); ctx.arc(hlX2, hlY2, currentR * 0.35, 0, 6.283);
        ctx.fillStyle = hlGr2; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, currentR, 0, 6.283);
        ctx.fillStyle = withAlpha(p.color, a * 0.08); ctx.fill();
        ctx.restore();

      } else if (p.type === 'sand') {
        applyCursorForce(p, 0.0004, 200);
        p.gustPhase += 0.015;
        const heightRatio = 1 - (p.y / canvas.height);
        const windGust = Math.sin(gustPhase * 0.5 + p.gustPhase) * 0.5 + 0.5;
        const windProfile = 0.3 + 0.7 * heightRatio;
        p.vx = p.baseVx * (0.5 + 0.8 * windGust) * windProfile;
        if (p.mode === 'saltation') {
          p.vy += 0.018;
          if (p.y > canvas.height) {
            p.vy = -(0.25 + Math.random() * 0.7) * (0.6 + 0.4 * windGust);
            p.y = canvas.height - 1;
            p.bounce++;
            if (p.bounce > 5) { p.mode = 'suspension'; p.baseVx *= 0.3; p.vy = (Math.random() - 0.5) * 0.08; }
          }
        }
        p.x += p.vx; p.y += p.vy;
        if (p.x > canvas.width + 8) p.x = -8;
        if (p.y < -5) { p.y = canvas.height - Math.random() * 20; p.vy = Math.random() * 0.1; }
        const ripple = 0.8 + 0.2 * Math.sin(p.x * 0.03 + p.ripplePhase + gustPhase * 0.2);
        const depthFade = Math.max(0, 1 - p.y / canvas.height * 0.3);
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fillStyle = withAlpha(p.color, p.alpha * (0.4 + 0.6 * windGust) * ripple * depthFade);
        ctx.fill();

      } else if (p.type === 'grid') {
        p.t += 0.004;
        const sp = 50, cx = canvas.width / 2, cy = canvas.height / 2;
        const depth = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time * 0.5));
        const twist = Math.sin(time * 0.15) * 0.3;
        for (let gx = 0; gx <= canvas.width; gx += sp) {
          for (let gy = 0; gy <= canvas.height; gy += sp) {
            const dx = (gx - cx) / canvas.width, dy = (gy - cy) / canvas.height;
            const d = Math.sqrt(dx * dx + dy * dy) * 200;
            const wave = Math.sin(d * 0.008 - p.t * 3 + dx * twist * 3 + dy * twist * 2) * depth;
            const wave2 = Math.sin(d * 0.015 + p.t * 1.5) * depth * 0.3;
            const combined = wave + wave2;
            const a = 0.15 * Math.max(0, combined);
            if (a < 0.003) continue;
            const r = 0.5 + 2.5 * Math.max(0, combined);
            ctx.beginPath(); ctx.arc(gx, gy, r, 0, 6.283);
            ctx.fillStyle = withAlpha(p.color, a); ctx.fill();
          }
        }

      } else if (p.type === 'nebulaWisp') {
        applyCursorForce(p, 0.0002, 300);
        p.x += p.vx; p.y += p.vy; p.pulse += p.pulseS; p.flowPhase += p.flowSpeed;
        if (p.x < -p.r - 50) p.x = canvas.width + p.r; else if (p.x > canvas.width + p.r + 50) p.x = -p.r;
        if (p.y < -p.r - 50) p.y = canvas.height + p.r; else if (p.y > canvas.height + p.r + 50) p.y = -p.r;
        const a = p.base_a * (0.5 + 0.5 * Math.sin(p.pulse));
        const flux = Math.sin(p.flowPhase) * p.distortX;
        const fluy = Math.cos(p.flowPhase * 0.7) * p.distortY;
        const gr = ctx.createRadialGradient(
          p.x + flux, p.y + fluy, 0, p.x, p.y, p.r
        );
        const innerColor = p.color;
        gr.addColorStop(0, withAlpha(innerColor, a));
        gr.addColorStop(0.2, withAlpha(innerColor, a * 0.5));
        gr.addColorStop(0.45, withAlpha(innerColor, a * 0.2));
        gr.addColorStop(0.7, withAlpha(innerColor, a * 0.05));
        gr.addColorStop(1, withAlpha(innerColor, 0));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fillStyle = gr; ctx.fill();

      } else if (p.type === 'lightning') {
        p.timer++;
        if (p.timer >= p.interval && p.life === 0) {
          p.segments = buildLightning(p.color);
          p.life = p.maxLife; p.timer = 0;
          p.interval = 100 + Math.floor(Math.random() * 250);
          p.flashAlpha = 1; p.coronaAlpha = 1;
        }
        if (p.flashAlpha > 0) p.flashAlpha *= 0.92;
        if (p.flashAlpha < 0.01) p.flashAlpha = 0;
        if (p.coronaAlpha > 0) p.coronaAlpha *= 0.96;
        if (p.coronaAlpha < 0.01) p.coronaAlpha = 0;
        if (p.life > 0) {
          const lr = p.life / p.maxLife;
          const aa = lr * 0.9;
          ctx.save();
          if (p.coronaAlpha > 0.01) {
            ctx.fillStyle = withAlpha(p.color, p.coronaAlpha * 0.03);
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          ctx.lineWidth = 0.2 + lr * 3;
          ctx.strokeStyle = withAlpha('#ffffff', aa * 0.95);
          ctx.shadowColor = p.color; ctx.shadowBlur = 25 + lr * 20;
          ctx.beginPath();
          for (let si = 0; si < p.segments.length; si++) {
            const seg = p.segments[si];
            if (seg.sub && lr < 0.4) continue;
            if (seg.sub2 && lr < 0.6) continue;
            if (si === 0 || seg.sub || seg.sub2) ctx.moveTo(seg.x1, seg.y1);
            ctx.lineTo(seg.x2, seg.y2);
          }
          ctx.stroke();
          ctx.shadowBlur = 5;
          ctx.lineWidth = 0.3 + lr * 1;
          ctx.strokeStyle = withAlpha('#ffffff', aa * 0.3);
          ctx.stroke();
          ctx.restore();
          p.life--;
        }

      } else if (p.type === 'steam') {
        applyCursorForce(p, 0.0005, 170);
        p.sw += p.swS;
        const vxDrift = Math.sin(p.sw * 0.5) * p.vortex;
        const noiseX = Math.sin(gustPhase * 0.2 + p.sw * 0.6) * 0.5 + Math.sin(time * 0.4 + p.sw * 0.3) * 0.2;
        const noiseY = Math.cos(gustPhase * 0.18 + p.sw * 0.4) * 0.12 + Math.sin(time * 0.3 + p.sw * 0.7) * 0.08;
        p.turbulenceX = noiseX + vxDrift;
        p.turbulenceY = noiseY;
        p.x += p.vx + Math.sin(p.sw) * 0.15 + p.turbulenceX;
        p.y += p.vy + p.turbulenceY;
        p.life -= p.decay; p.r += 0.06 + 0.04 * Math.sin(p.sw);
        if (p.life <= 0) {
          p.x = canvas.width * (0.1 + Math.random() * 0.8);
          p.y = canvas.height + Math.random() * 80;
          p.life = 0.3 + Math.random() * 0.7;
          p.r = 10 + Math.random() * 50;
        }
        const aa = p.base_a * p.life;
        const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        gr.addColorStop(0, withAlpha(p.color, aa));
        gr.addColorStop(0.25, withAlpha(p.color, aa * 0.55));
        gr.addColorStop(0.5, withAlpha(p.color, aa * 0.2));
        gr.addColorStop(0.75, withAlpha(p.color, aa * 0.06));
        gr.addColorStop(1, withAlpha(p.color, 0));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fillStyle = gr; ctx.fill();

      } else if (p.type === 'snow') {
        applyCursorForce(p, 0.00025, 200);
        p.sw += p.swS;
        p.x += p.vx + Math.sin(p.sw) * p.wobble;
        p.y += p.vy;
        p.melt += 0.0003;
        if (p.y > canvas.height + 10) { p.y = -10 - Math.random() * 80; p.x = Math.random() * canvas.width; p.melt = 0; }
        const a = p.alpha * (1 - p.melt);
        if (a <= 0) { p.y = -10; p.melt = 0; }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fillStyle = withAlpha(p.color, a * 0.6);
        ctx.fill();

      } else if (p.type === 'firefly') {
        applyCursorForce(p, 0.0003, 200);
        p.pulse += p.pulseS; p.twinklePhase += 0.03;
        p.wanderTimer++;
        if (p.wanderTimer >= p.wanderInterval) {
          p.targetX = Math.random() * canvas.width;
          p.targetY = Math.random() * canvas.height;
          p.wanderTimer = 0;
          p.wanderInterval = 40 + Math.floor(Math.random() * 100);
        }
        p.vx += (p.targetX - p.x) * 0.002 + (Math.random() - 0.5) * 0.02;
        p.vy += (p.targetY - p.y) * 0.002 + (Math.random() - 0.5) * 0.02;
        p.vx = Math.max(-0.3, Math.min(0.3, p.vx));
        p.vy = Math.max(-0.3, Math.min(0.3, p.vy));
        p.x += p.vx; p.y += p.vy;
        if (p.x < -20) p.x = canvas.width + 20; else if (p.x > canvas.width + 20) p.x = -20;
        if (p.y < -20) p.y = canvas.height + 20; else if (p.y > canvas.height + 20) p.y = -20;
        const glow = 0.3 + 0.7 * Math.abs(Math.sin(p.pulse));
        const twinkle = 0.6 + 0.4 * Math.sin(p.twinklePhase);
        const a = glow * twinkle;
        ctx.save();
        const gr2 = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 8);
        gr2.addColorStop(0, withAlpha(p.color, a * 0.5));
        gr2.addColorStop(0.3, withAlpha(p.color, a * 0.15));
        gr2.addColorStop(1, withAlpha(p.color, 0));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 8, 0, 6.283);
        ctx.fillStyle = gr2; ctx.fill();
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fillStyle = withAlpha('#ffffff', a * 0.7);
        ctx.fill();
        ctx.restore();

      } else if (p.type === 'rain') {
        p.x += p.windOffset + 0.1;
        p.y += p.speed;
        if (p.y > canvas.height + p.len) { p.y = -p.len; p.x = Math.random() * canvas.width; }
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.windOffset * p.len * 0.3, p.y + p.len);
        ctx.strokeStyle = withAlpha(p.color, p.alpha);
        ctx.lineWidth = 0.5 + Math.random() * 0.3;
        ctx.stroke();

      } else if (p.type === 'fog') {
        applyCursorForce(p, 0.0001, 350);
        p.pulse += p.pulseS; p.drift += 0.003;
        p.x += p.vx + Math.sin(p.drift) * 0.15;
        p.y += p.vy;
        if (p.y < -p.r) { p.y = canvas.height * (0.7 + Math.random() * 0.3); p.x = Math.random() * canvas.width; }
        const a = p.base_a * (0.5 + 0.5 * Math.sin(p.pulse));
        const gr2 = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        gr2.addColorStop(0, withAlpha(p.color, a));
        gr2.addColorStop(0.3, withAlpha(p.color, a * 0.35));
        gr2.addColorStop(0.6, withAlpha(p.color, a * 0.1));
        gr2.addColorStop(1, withAlpha(p.color, 0));
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283);
        ctx.fillStyle = gr2; ctx.fill();
      }
    }
    animId = requestAnimationFrame(draw);
  }

  const EFFECTS = {
    'Obsidian': () => { fxStars(200, '#4f8cff', 0.05, 0.7); fxStars(90, '#7aaeff', 0.025, 0.45); fxStars(40, '#ffffff', 0.01, 0.2); fxShootingStars(7, '#a8c8ff'); },
    'Abyss': () => { fxBubbles(18, '#00b4d8'); fxBubbles(10, '#0e7490'); fxRisingBubbles(55, '#67e8f9'); fxStars(40, '#48cae4', 0.035, 0.5); },
    'Emerald': () => { fxEmbers(120, 'rgb(0,214,143)'); fxEmbers(45, 'rgb(45,212,191)'); fxStars(40, '#00d68f', 0.03, 0.45); },
    'Crimson': () => { fxEmbers(140, 'rgb(255,77,106)'); fxEmbers(50, 'rgb(220,38,38)'); fxLightning('#ff4d6a'); },
    'Sakura': () => { fxSakura(55); fxStars(60, '#f9a8d4', 0.025, 0.6); fxStars(30, '#fbcfe8', 0.015, 0.35); },
    'Nebula': () => { fxNebulaWisps(22); fxStars(160, '#e879f9', 0.035, 0.7); fxStars(70, '#a78bfa', 0.02, 0.35); },
    'Desert': () => { fxSand(300, '#d4a030'); fxSand(120, '#f59e0b'); fxSand(80, '#fcd34d'); },
    'Terminal': () => { fxMatrix('#00ff41'); },
    'Slate': () => { fxGrid('#38bdf8'); fxStars(90, '#38bdf8', 0.025, 0.6); fxStars(45, '#7dd3fc', 0.015, 0.35); },
    'Mocha': () => { fxEmbers(60, 'rgb(212,132,90)'); fxEmbers(30, 'rgb(200,160,96)'); fxSand(100, '#c8a060'); fxSteam(28); },
    'Snow': () => { fxSnow(140); fxStars(60, '#aaccff', 0.02, 0.5); },
    'Fireflies': () => { fxFireflies(35); fxStars(80, '#ffee88', 0.025, 0.5); },
    'Rain': () => { fxRain(200); },
    'Fog': () => { fxFog(18); fxStars(30, '#c8c0d0', 0.015, 0.35); },
  };

  function _readIntensity() {
    try {
      const raw = parseInt(localStorage.getItem('tp_fx_intensity') || '85', 10);
      if (!isNaN(raw)) return Math.max(0.2, Math.min(1, raw / 100));
    } catch (e) {}
    return 0.85;
  }

  window.setThemeEffectIntensity = function(opacity) {
    const clamped = Math.max(0.2, Math.min(1, Number(opacity) || 0.85));
    if (animId) canvas.style.opacity = String(clamped);
  };

  window.applyThemeEffect = function(themeName) {
    stopFx();
    const override = localStorage.getItem('tp_effect_override');
    let key = override && EFFECTS[override] ? override : null;
    if (!key && themeName) {
      if (String(themeName).includes('Arctic')) key = 'Snow';
      else key = Object.keys(EFFECTS).find(k => String(themeName).includes(k));
    }
    if (!key) return;
    resize();
    document.body.classList.add('theme-' + key);
    canvas.style.opacity = String(_readIntensity());
    EFFECTS[key]();
    if (!animId) animId = requestAnimationFrame(draw);
  };
  window.stopThemeEffect = stopFx;
  window.__getEffectKey = function(n) { return n ? (Object.keys(EFFECTS).find(k => String(n).includes(k)) || null) : null; };
})();
