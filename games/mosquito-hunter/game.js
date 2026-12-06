/**
 * MasalaArcade — Mosquito Hunter
 * Mobile-first HTML5 Canvas arcade game with Indian cartoon comedy visuals,
 * delta-time movement, 4 mosquito types, combos, progression, and localStorage persistence.
 */
(function () {
  'use strict';

  const BEST_KEY = 'masalaarcade_mosquito_best';
  const MAX_LIVES = 5;

  const MOSQUITO_TYPES = {
    normal: {
      label: 'Desi',
      points: 10,
      radius: 24,
      speed: 105,
      hp: 1,
      lifeTime: 5.4,
      bodyColor: '#ff4757',
      headColor: '#4b4e6d',
      wingColor: 'rgba(214, 244, 255, 0.82)'
    },
    fast: {
      label: 'Speedy',
      points: 25,
      radius: 20,
      speed: 178,
      hp: 1,
      lifeTime: 4.3,
      bodyColor: '#ff7f50',
      headColor: '#2f3542',
      wingColor: 'rgba(255, 234, 167, 0.85)'
    },
    bonus: {
      label: 'Golden',
      points: 50,
      radius: 23,
      speed: 140,
      hp: 1,
      lifeTime: 4.0,
      bodyColor: '#ffd32a',
      headColor: '#cc8e35',
      wingColor: 'rgba(255, 250, 200, 0.9)'
    },
    rare: {
      label: 'VIP Boss',
      points: 100,
      radius: 27,
      speed: 132,
      hp: 2,
      lifeTime: 5.8,
      bodyColor: '#9b59b6',
      headColor: '#1e272e',
      wingColor: 'rgba(190, 230, 255, 0.88)'
    }
  };

  // DOM references
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const hudScore = document.getElementById('hudScore');
  const hudCombo = document.getElementById('hudCombo');
  const comboPill = document.getElementById('comboPill');
  const hudLives = document.getElementById('hudLives');
  const btnMute = document.getElementById('btnMute');
  const btnPause = document.getElementById('btnPause');

  const startOverlay = document.getElementById('startOverlay');
  const pauseOverlay = document.getElementById('pauseOverlay');
  const gameOverOverlay = document.getElementById('gameOverOverlay');

  const startBest = document.getElementById('startBest');
  const btnPlay = document.getElementById('btnPlay');
  const btnResume = document.getElementById('btnResume');
  const btnPauseRestart = document.getElementById('btnPauseRestart');
  const btnPlayAgain = document.getElementById('btnPlayAgain');

  const startMuteBtn = document.getElementById('startMuteBtn');
  const pauseMuteBtn = document.getElementById('pauseMuteBtn');
  const startVol = document.getElementById('startVol');
  const pauseVol = document.getElementById('pauseVol');

  const reactionBubble = document.getElementById('reactionBubble');
  const reactionText = document.getElementById('reactionText');
  const milestoneBanner = document.getElementById('milestoneBanner');

  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');
  const finalComboEl = document.getElementById('finalCombo');
  const finalKillsEl = document.getElementById('finalKills');
  const overBadge = document.getElementById('overBadge');
  const overQuote = document.getElementById('overQuote');

  // Audio Manager
  let bubbleTimer = null;
  let milestoneTimer = null;
  const audio = new window.MasalaAudioManager({
    manifestUrl: 'assets/audio/manifest.json',
    basePath: 'assets/audio/',
    onReaction: showReactionBubble
  });
  audio.init();

  // Game State
  const state = {
    mode: 'start', // 'start' | 'playing' | 'paused' | 'gameover'
    width: 360,
    height: 600,
    dpr: 1,
    score: 0,
    bestScore: loadBestScore(),
    lives: MAX_LIVES,
    combo: 0,
    highestCombo: 1,
    kills: 0,
    elapsed: 0,
    spawnTimer: 0.7,
    nextMilestone: 250,
    shakeTime: 0,
    shakeIntensity: 0,
    damageFlash: 0,
    fanAngle: 0,
    mosquitos: [],
    splats: [],
    particles: [],
    popups: [],
    missRings: [],
    character: {
      shakePhase: 0,
      happyTimer: 0,
      shootTimer: 0,
      targetX: 0,
      targetY: 0
    }
  };

  // Cached offscreen bedroom backdrop + user scene image
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const sceneImg = new Image();
  let sceneLoaded = false;
  sceneImg.onload = () => {
    sceneLoaded = true;
    drawBedroomBackdrop(bgCtx, state.width, state.height);
  };
  sceneImg.src = 'assets/images/bedroom-scene.jpg';

  function loadBestScore() {
    try {
      const val = Number(localStorage.getItem(BEST_KEY));
      return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveBestScore(val) {
    try {
      localStorage.setItem(BEST_KEY, String(val));
    } catch (_) {
      // Ignore
    }
  }

  function showReactionBubble({ text }) {
    if (!text) return;
    reactionText.textContent = text;
    reactionBubble.hidden = false;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      reactionBubble.hidden = true;
    }, 2400);
  }

  function showMilestone(text) {
    milestoneBanner.textContent = text;
    milestoneBanner.hidden = false;
    clearTimeout(milestoneTimer);
    milestoneTimer = setTimeout(() => {
      milestoneBanner.hidden = true;
    }, 1800);
  }

  function syncAudioUI() {
    const muted = audio.isMuted();
    const volPct = Math.round(audio.getVolume() * 100);
    btnMute.textContent = muted ? '🔇' : '🔊';
    startMuteBtn.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    pauseMuteBtn.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
    startVol.value = String(volPct);
    pauseVol.value = String(volPct);
  }

  function updateHUD() {
    hudScore.textContent = String(state.score);
    const mult = getMultiplier();
    hudCombo.textContent = `x${mult}`;
    comboPill.classList.toggle('hot', state.combo >= 3);
    const hearts = '❤️'.repeat(Math.max(0, state.lives)) + '🖤'.repeat(Math.max(0, MAX_LIVES - state.lives));
    hudLives.textContent = hearts;
    hudLives.setAttribute('aria-label', `${state.lives} lives remaining`);
    startBest.textContent = String(state.bestScore);
  }

  function getMultiplier() {
    if (state.combo >= 12) return 5;
    if (state.combo >= 8) return 4;
    if (state.combo >= 5) return 3;
    if (state.combo >= 2) return 2;
    return 1;
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.width = Math.max(300, Math.floor(rect.width));
    state.height = Math.max(320, Math.floor(rect.height));
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    bgCanvas.width = canvas.width;
    bgCanvas.height = canvas.height;
    bgCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    drawBedroomBackdrop(bgCtx, state.width, state.height);
  }

  function getSceneLayout(w, h) {
    if (!sceneLoaded || !sceneImg.naturalWidth) return null;
    const iw = sceneImg.naturalWidth;
    const ih = sceneImg.naturalHeight;
    // In portrait, scale so the full bed + character (x ~0.13..0.85) fit unclipped and centered
    const isPortrait = w < h;
    const scale = isPortrait ? (w / (iw * 0.76)) : Math.max(w / iw, h / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const focalX = 0.49;
    let dx = w * 0.5 - dw * focalX;
    if (!isPortrait) {
      dx = Math.min(0, Math.max(w - dw, dx));
    }
    const dy = h - dh;
    return { dx, dy, dw, dh };
  }

  function drawBedroomBackdrop(c, w, h) {
    if (sceneLoaded && sceneImg.naturalWidth) {
      const lay = getSceneLayout(w, h);
      if (lay.dy > 0) {
        const wallExt = c.createLinearGradient(0, 0, 0, lay.dy + 20);
        wallExt.addColorStop(0, '#16121b');
        wallExt.addColorStop(1, '#3b2c2a');
        c.fillStyle = wallExt;
        c.fillRect(0, 0, w, lay.dy + 20);
      }
      c.drawImage(sceneImg, lay.dx, lay.dy, lay.dw, lay.dh);
      // Slight dark vignette at top for crisp HUD readability
      const topGrad = c.createLinearGradient(0, 0, 0, h * 0.24);
      topGrad.addColorStop(0, 'rgba(9, 11, 20, 0.58)');
      topGrad.addColorStop(1, 'rgba(9, 11, 20, 0)');
      c.fillStyle = topGrad;
      c.fillRect(0, 0, w, h * 0.24);
      return;
    }

    // Fallback wall gradient while image loads
    // Wall gradient (cozy Indian bedroom at night)
    const wallGrad = c.createLinearGradient(0, 0, 0, h);
    wallGrad.addColorStop(0, '#141836');
    wallGrad.addColorStop(0.65, '#22214b');
    wallGrad.addColorStop(1, '#1a1530');
    c.fillStyle = wallGrad;
    c.fillRect(0, 0, w, h);

    // Subtle wall dado / border stripe
    const floorY = h * 0.78;
    c.fillStyle = '#2d2856';
    c.fillRect(0, floorY - 12, w, 12);
    c.fillStyle = '#181329';
    c.fillRect(0, floorY, w, h - floorY);

    // Window with moon, stars, and curtains
    const winW = Math.min(130, w * 0.34);
    const winH = Math.min(125, h * 0.22);
    const winX = w - winW - Math.max(16, w * 0.06);
    const winY = Math.max(54, h * 0.11);

    const skyGrad = c.createLinearGradient(winX, winY, winX, winY + winH);
    skyGrad.addColorStop(0, '#070e26');
    skyGrad.addColorStop(1, '#152957');
    c.fillStyle = skyGrad;
    roundRect(c, winX, winY, winW, winH, 8);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#5c4e7e';
    c.stroke();

    // Moon & stars
    c.fillStyle = '#ffe58f';
    c.beginPath();
    c.arc(winX + winW * 0.72, winY + winH * 0.28, 12, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#0c183c';
    c.beginPath();
    c.arc(winX + winW * 0.77, winY + winH * 0.25, 10, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#ffffff';
    [[0.24, 0.24, 1.8], [0.46, 0.18, 1.4], [0.34, 0.56, 1.7], [0.76, 0.7, 1.5]].forEach(([sx, sy, sr]) => {
      c.beginPath();
      c.arc(winX + winW * sx, winY + winH * sy, sr, 0, Math.PI * 2);
      c.fill();
    });

    // Window panes
    c.strokeStyle = '#5c4e7e';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(winX + winW / 2, winY);
    c.lineTo(winX + winW / 2, winY + winH);
    c.moveTo(winX, winY + winH / 2);
    c.lineTo(winX + winW, winY + winH / 2);
    c.stroke();

    // Curtains
    c.fillStyle = '#c44569';
    c.beginPath();
    c.moveTo(winX - 8, winY - 4);
    c.quadraticCurveTo(winX + 14, winY + winH * 0.5, winX + 4, winY + winH + 8);
    c.lineTo(winX - 8, winY + winH + 8);
    c.closePath();
    c.fill();

    c.beginPath();
    c.moveTo(winX + winW + 8, winY - 4);
    c.quadraticCurveTo(winX + winW - 14, winY + winH * 0.5, winX + winW - 4, winY + winH + 8);
    c.lineTo(winX + winW + 8, winY + winH + 8);
    c.closePath();
    c.fill();

    // Wall clock on left
    const clkX = Math.max(48, w * 0.16);
    const clkY = winY + 26;
    c.fillStyle = '#f8efd4';
    c.beginPath();
    c.arc(clkX, clkY, 20, 0, Math.PI * 2);
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = '#d4a348';
    c.stroke();
    c.strokeStyle = '#1e1c2a';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(clkX, clkY);
    c.lineTo(clkX, clkY - 11);
    c.moveTo(clkX, clkY);
    c.lineTo(clkX + 8, clkY + 4);
    c.stroke();

    // Night lamp on bedside table (left)
    const tblW = Math.min(58, w * 0.14);
    const tblX = Math.max(10, w * 0.03);
    const tblY = floorY - 34;
    c.fillStyle = '#5a3938';
    roundRect(c, tblX, tblY, tblW, 42, 5);
    c.fill();

    // Warm lamp glow
    const lampCx = tblX + tblW * 0.5;
    const lampCy = tblY - 24;
    const glow = c.createRadialGradient(lampCx, lampCy, 6, lampCx, lampCy, 120);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.36)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    c.fillStyle = glow;
    c.fillRect(0, lampCy - 120, 210, 240);

    // Lamp stand & shade
    c.fillStyle = '#d9a441';
    c.fillRect(lampCx - 3, tblY - 16, 6, 16);
    c.fillStyle = '#ffbe55';
    c.beginPath();
    c.moveTo(lampCx - 16, tblY - 16);
    c.lineTo(lampCx + 16, tblY - 16);
    c.lineTo(lampCx + 10, tblY - 36);
    c.lineTo(lampCx - 10, tblY - 36);
    c.closePath();
    c.fill();

    // Centered Cartoon Bed & Pillows
    const bedW = Math.min(280, w * 0.72);
    const bedX = (w - bedW) * 0.5;
    const bedY = floorY - 26;

    // Wooden Headboard (centered behind pillows)
    c.fillStyle = '#6d433d';
    roundRect(c, bedX + 12, bedY - 48, bedW - 24, 54, 10);
    c.fill();
    c.strokeStyle = '#3f2420';
    c.lineWidth = 3;
    c.stroke();

    // Mattress & patterned Indian bedsheet
    c.fillStyle = '#f3e5d0';
    roundRect(c, bedX, bedY, bedW, 42, 10);
    c.fill();
    c.fillStyle = '#e17055';
    roundRect(c, bedX, bedY + 18, bedW, 24, 8);
    c.fill();
    c.fillStyle = '#fdcb6e';
    c.fillRect(bedX + 12, bedY + 24, bedW - 24, 5);

    // Cozy Pillows on the centered bed
    c.fillStyle = '#fff5e4';
    roundRect(c, bedX + bedW * 0.22, bedY - 18, bedW * 0.56, 22, 9);
    c.fill();
    c.strokeStyle = '#d4bfa0';
    c.lineWidth = 2;
    c.stroke();
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function startGame() {
    audio.unlock();
    audio.playSfx('click');
    state.mode = 'playing';
    state.score = 0;
    state.lives = MAX_LIVES;
    state.combo = 0;
    state.highestCombo = 1;
    state.kills = 0;
    state.elapsed = 0;
    state.spawnTimer = 0.45;
    state.nextMilestone = 250;
    state.shakeTime = 0;
    state.damageFlash = 0;
    state.mosquitos = [];
    state.splats = [];
    state.particles = [];
    state.popups = [];
    state.missRings = [];

    reactionBubble.hidden = true;
    milestoneBanner.hidden = true;
    startOverlay.hidden = true;
    startOverlay.classList.remove('show');
    pauseOverlay.hidden = true;
    gameOverOverlay.hidden = true;
    btnPause.disabled = false;

    updateHUD();
    spawnMosquito();
  }

  function pauseGame() {
    if (state.mode !== 'playing') return;
    state.mode = 'paused';
    pauseOverlay.hidden = false;
    audio.stopVoice();
    audio.stopMacharBuzz();
  }

  function resumeGame() {
    if (state.mode !== 'paused') return;
    audio.unlock();
    audio.playSfx('click');
    state.mode = 'playing';
    pauseOverlay.hidden = true;
  }

  function endGame() {
    state.mode = 'gameover';
    btnPause.disabled = true;
    audio.stopMacharBuzz();

    const isNewBest = state.score > state.bestScore && state.score > 0;
    if (isNewBest) {
      state.bestScore = state.score;
      saveBestScore(state.bestScore);
    }

    finalScoreEl.textContent = String(state.score);
    finalBestEl.textContent = String(state.bestScore);
    finalComboEl.textContent = `x${state.highestCombo}`;
    finalKillsEl.textContent = String(state.kills);

    if (isNewBest) {
      overBadge.textContent = '🏆 NEW HIGH SCORE!';
      audio.playSfx('highscore');
      const reaction = audio.triggerReaction('highscore', { force: true });
      overQuote.textContent = reaction ? reaction.text : 'Naya Record! Mohalle ke asli Mosquito Hunter!';
    } else {
      overBadge.textContent = '😴 GOOD NIGHT!';
      audio.playSfx('gameover');
      const reaction = audio.triggerReaction('gameover', { force: true });
      overQuote.textContent = reaction ? reaction.text : 'Machharon ne party rakh li! Tumhare liye Good Night!';
    }

    updateHUD();
    gameOverOverlay.hidden = false;
  }

  function chooseMosquitoType() {
    const t = state.elapsed;
    const r = Math.random();
    if (t > 20 && r < 0.12) return 'rare';
    if (t > 10 && r < 0.24) return 'bonus';
    if (t > 6 && r < 0.50) return 'fast';
    return 'normal';
  }

  function spawnMosquito() {
    const typeKey = chooseMosquitoType();
    const spec = MOSQUITO_TYPES[typeKey];
    const diffScale = 1 + Math.min(1.15, state.elapsed / 75);

    const pad = 42;
    const fromLeft = Math.random() < 0.5;
    const x = fromLeft ? -20 : state.width + 20;
    const y = 70 + Math.random() * Math.max(120, state.height - 200);
    const targetX = pad + Math.random() * (state.width - pad * 2);
    const targetY = 75 + Math.random() * Math.max(120, state.height - 210);

    const angle = Math.atan2(targetY - y, targetX - x);
    const speed = spec.speed * diffScale * (0.9 + Math.random() * 0.25);

    state.mosquitos.push({
      type: typeKey,
      spec,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      speed,
      hp: spec.hp,
      maxHp: spec.hp,
      age: 0,
      lifeTime: Math.max(2.9, spec.lifeTime - Math.min(1.3, state.elapsed / 95)),
      waveAmp: 38 + Math.random() * 48,
      waveFreq: 3.2 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
      wingPhase: Math.random() * 10,
      hitFlash: 0
    });
    audio.playMacharBuzz();
  }

  function handleCanvasPointerDown(e) {
    if (state.mode !== 'playing') return;
    e.preventDefault();
    audio.unlock();

    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    state.character.shootTimer = 0.22;
    state.character.targetX = px;
    state.character.targetY = py;

    // Check top-most mosquito first with generous mobile touch tolerance
    let hitIndex = -1;
    let bestDist = Infinity;
    for (let i = state.mosquitos.length - 1; i >= 0; i--) {
      const m = state.mosquitos[i];
      const hitRadius = m.spec.radius + 18;
      const dx = px - m.x;
      const dy = py - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= hitRadius && dist < bestDist) {
        bestDist = dist;
        hitIndex = i;
      }
    }

    if (hitIndex === -1) {
      // Missed tap: soft whoosh, no life penalty
      audio.playSfx('miss');
      state.missRings.push({ x: px, y: py, age: 0, maxAge: 0.28 });
      return;
    }

    const m = state.mosquitos[hitIndex];
    m.hp -= 1;
    m.hitFlash = 0.16;

    if (m.hp > 0) {
      // VIP Boss took 1st hit
      audio.playSfx('slap');
      spawnParticles(m.x, m.y, '#9b59b6', 8);
      state.popups.push({
        x: m.x,
        y: m.y - 16,
        text: 'HELMET CRACK!',
        color: '#60d8e8',
        age: 0,
        maxAge: 0.75
      });
      return;
    }

    // Mosquito eliminated!
    state.mosquitos.splice(hitIndex, 1);
    state.kills += 1;
    state.combo += 1;
    state.character.happyTimer = 0.85;
    const mult = getMultiplier();
    if (mult > state.highestCombo) state.highestCombo = mult;

    const gained = m.spec.points * mult;
    state.score += gained;

    // Bonus mosquito can restore 1 life if below max
    let bonusLifeText = '';
    if (m.type === 'bonus' && state.lives < MAX_LIVES) {
      state.lives += 1;
      bonusLifeText = ' +1 ❤️';
    }

    // Screen shake & comic splat
    state.shakeTime = 0.13;
    state.shakeIntensity = m.type === 'rare' ? 6 : 3.5;

    const words = ['PHATT!', 'SPLAT!', 'DHISHUM!', 'KHALLAS!'];
    state.splats.push({
      x: m.x,
      y: m.y,
      color: m.spec.bodyColor,
      word: m.type === 'rare' ? 'BOSS SMASH!' : words[Math.floor(Math.random() * words.length)],
      age: 0,
      maxAge: 0.55
    });
    spawnParticles(m.x, m.y, m.spec.bodyColor, m.type === 'bonus' ? 18 : 12);

    state.popups.push({
      x: m.x,
      y: m.y - 18,
      text: `+${gained}${mult > 1 ? ` (x${mult})` : ''}${bonusLifeText}`,
      color: m.type === 'bonus' ? '#ffd32a' : '#6ee7a8',
      age: 0,
      maxAge: 0.9
    });

    // Audio & comedy reactions
    if (m.type === 'bonus') {
      audio.playSfx('bonus');
      audio.triggerReaction('bonus');
    } else if (state.combo > 0 && state.combo % 5 === 0) {
      audio.playSfx('combo');
      audio.triggerReaction('combo');
    } else {
      audio.playSfx('slap');
      if (Math.random() < 0.45) {
        audio.triggerReaction('hit');
      }
    }

    if (state.score >= state.nextMilestone) {
      showMilestone(`🔥 ${state.nextMilestone} PTS MILESTONE!`);
      state.nextMilestone += 250;
    }

    updateHUD();
  }

  function spawnParticles(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 145;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4,
        color,
        age: 0,
        maxAge: 0.35 + Math.random() * 0.25
      });
    }
  }

  function update(dt) {
    state.fanAngle += dt * 5.2;
    state.character.shakePhase += dt * 18;
    if (state.character.happyTimer > 0) {
      state.character.happyTimer = Math.max(0, state.character.happyTimer - dt);
    }
    if (state.character.shootTimer > 0) {
      state.character.shootTimer = Math.max(0, state.character.shootTimer - dt);
    }

    if (state.mode !== 'playing') return;

    state.elapsed += dt;
    if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
    if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - dt);

    // Progressive spawn rate
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnMosquito();
      const baseInterval = Math.max(0.42, 1.38 - state.elapsed * 0.013);
      state.spawnTimer = baseInterval * (0.8 + Math.random() * 0.4);
    }

    // Update mosquitoes
    const margin = 30;
    for (let i = state.mosquitos.length - 1; i >= 0; i--) {
      const m = state.mosquitos[i];
      m.age += dt;
      m.wingPhase += dt * 42;
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt);

      // Curved + unpredictable movement
      const perpAngle = Math.atan2(m.vy, m.vx) + Math.PI / 2;
      const wave = Math.sin(m.age * m.waveFreq + m.phase) * m.waveAmp;

      m.x += (m.vx + Math.cos(perpAngle) * wave) * dt;
      m.y += (m.vy + Math.sin(perpAngle) * wave) * dt;

      // Bounce inside play area until near escape time
      if (m.age < m.lifeTime - 0.8) {
        if (m.x < margin) { m.x = margin; m.vx = Math.abs(m.vx); }
        if (m.x > state.width - margin) { m.x = state.width - margin; m.vx = -Math.abs(m.vx); }
        if (m.y < 64) { m.y = 64; m.vy = Math.abs(m.vy); }
        if (m.y > state.height - 64) { m.y = state.height - 64; m.vy = -Math.abs(m.vy); }
      }

      // Escaped!
      if (m.age >= m.lifeTime) {
        state.mosquitos.splice(i, 1);
        state.combo = 0;
        state.lives -= 1;
        state.damageFlash = 0.28;

        state.popups.push({
          x: Math.min(state.width - 55, Math.max(55, m.x)),
          y: Math.min(state.height - 40, Math.max(70, m.y)),
          text: 'ESCAPED! -1 ❤️',
          color: '#ff5768',
          age: 0,
          maxAge: 0.95
        });

        updateHUD();

        if (state.lives <= 0) {
          endGame();
          return;
        } else {
          audio.playSfx(state.lives <= 2 ? 'life_lost' : 'escape');
          audio.triggerReaction(state.lives <= 2 ? 'life_lost' : 'escape');
        }
      }
    }

    // Update effects
    updateEffectList(state.splats, dt);
    updateEffectList(state.missRings, dt);
    updateEffectList(state.popups, dt, p => { p.y -= 36 * dt; });
    updateEffectList(state.particles, dt, p => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;
    });
  }

  function updateEffectList(list, dt, stepFn) {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      item.age += dt;
      if (stepFn) stepFn(item);
      if (item.age >= item.maxAge) list.splice(i, 1);
    }
  }

  function render() {
    ctx.save();
    if (state.shakeTime > 0) {
      const sx = (Math.random() - 0.5) * state.shakeIntensity * 2;
      const sy = (Math.random() - 0.5) * state.shakeIntensity * 2;
      ctx.translate(sx, sy);
    }

    // Draw cached bedroom background
    ctx.drawImage(bgCanvas, 0, 0, state.width, state.height);

    // Draw animated ceiling fan only when using fallback backdrop
    if (!sceneLoaded) {
      drawCeilingFan(ctx, state.width * 0.5, 18, state.fanAngle);
    }

    // Draw animated bottle-shaking + shooting/happy overlay on character
    drawBedCharacter(ctx, state.width, state.height);

    // Miss rings
    for (const r of state.missRings) {
      const t = r.age / r.maxAge;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * (1 - t)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, 10 + t * 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Comic splats
    for (const s of state.splats) {
      const t = s.age / s.maxAge;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.translate(s.x, s.y);
      ctx.scale(0.85 + t * 0.35, 0.85 + t * 0.35);
      drawStarburst(ctx, 0, 0, 10, 26, 14, s.color, '#ffc857');
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.word, 0, 0);
      ctx.restore();
    }

    // Particles
    for (const p of state.particles) {
      const t = p.age / p.maxAge;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Mosquitoes
    for (const m of state.mosquitos) {
      drawMosquito(ctx, m);
    }

    // Floating score popups
    for (const pop of state.popups) {
      const t = pop.age / pop.maxAge;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.font = '900 15px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#090b14';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // Damage red flash
    if (state.damageFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 80, ${state.damageFlash * 0.85})`;
      ctx.fillRect(0, 0, state.width, state.height);
    }

    ctx.restore();
  }

  function drawBedCharacter(c, w, h) {
    const isHappy = state.character.happyTimer > 0;
    const isShooting = state.character.shootTimer > 0;
    const shake = isShooting ? 0 : Math.sin(state.character.shakePhase) * 4.5;

    if (sceneLoaded && sceneImg.naturalWidth) {
      const lay = getSceneLayout(w, h);
      const bottleX = lay.dx + lay.dw * 0.465;
      const bottleY = lay.dy + lay.dh * 0.705;
      const faceX = lay.dx + lay.dw * 0.335;
      const faceY = lay.dy + lay.dh * 0.495;

      c.save();

      // Animated bottle-shake motion lines & subtle pulse over the bottle
      if (!isShooting) {
        const jiggle = Math.sin(state.character.shakePhase);
        c.strokeStyle = `rgba(255, 240, 180, ${0.55 + Math.abs(jiggle) * 0.35})`;
        c.lineWidth = 2.5;
        c.lineCap = 'round';
        c.beginPath();
        c.arc(bottleX - 24 + shake * 0.6, bottleY - 8, 12, 2.2, 3.8);
        c.stroke();
        c.beginPath();
        c.arc(bottleX + 26 + shake * 0.6, bottleY - 8, 12, -0.7, 0.9);
        c.stroke();
      } else {
        // Comic spray/zap beam from bottle nozzle to tap target
        const t = state.character.shootTimer / 0.22;
        c.strokeStyle = `rgba(255, 200, 87, ${t * 0.9})`;
        c.lineWidth = 6 * t + 1.5;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(bottleX - 18, bottleY - 12);
        c.lineTo(state.character.targetX, state.character.targetY);
        c.stroke();

        // Muzzle flash at bottle tip
        c.fillStyle = `rgba(255, 235, 130, ${t * 0.85})`;
        c.beginPath();
        c.arc(bottleX - 18, bottleY - 12, 12 * t + 4, 0, Math.PI * 2);
        c.fill();
      }

      // Happy expression glow & comic sparkles around face on hit
      if (isHappy) {
        const ht = state.character.happyTimer / 0.85;
        const glow = c.createRadialGradient(faceX, faceY, 4, faceX, faceY, 46);
        glow.addColorStop(0, `rgba(255, 215, 80, ${0.42 * ht})`);
        glow.addColorStop(1, 'rgba(255, 215, 80, 0)');
        c.fillStyle = glow;
        c.beginPath();
        c.arc(faceX, faceY, 46, 0, Math.PI * 2);
        c.fill();

        c.fillStyle = `rgba(255, 230, 100, ${ht})`;
        c.font = '900 16px Inter, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText('★', faceX - 28, faceY - 22 - (1 - ht) * 12);
        c.fillText('★', faceX + 26, faceY - 26 - (1 - ht) * 14);
      }

      c.restore();
      return;
    }

    // Fallback procedural character if image hasn't loaded yet
    const floorY = h * 0.78;
    const bedY = floorY - 26;
    const cx = w * 0.5;
    const bottleAngle = isShooting
      ? Math.atan2(state.character.targetY - (bedY + 4), state.character.targetX - cx) + Math.PI * 0.5
      : -0.35 + Math.sin(state.character.shakePhase) * 0.25;

    c.save();

    // Torso (white kurta) resting on centered bed
    c.fillStyle = '#f2efe9';
    c.strokeStyle = '#2d2838';
    c.lineWidth = 2.5;
    roundRect(c, cx - 32, bedY - 6, 64, 30, 12);
    c.fill();
    c.stroke();

    // Head on pillow
    const headY = bedY - 20;
    c.fillStyle = '#e0a97c';
    c.beginPath();
    c.arc(cx, headY, 17, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Silver-grey hair & beard
    c.fillStyle = '#dcdde1';
    c.beginPath();
    c.arc(cx, headY - 5, 17, Math.PI * 1.05, Math.PI * 1.95);
    c.fill();
    c.beginPath();
    c.arc(cx, headY + 4, 14, 0.15, Math.PI - 0.15);
    c.fill();

    // Glasses
    c.fillStyle = '#1e272e';
    c.fillRect(cx - 12, headY - 6, 10, 7);
    c.fillRect(cx + 2, headY - 6, 10, 7);
    c.fillRect(cx - 2, headY - 4, 4, 2);

    // Expression: Happy laughing when shooting/hitting, focused grin while shaking bottle
    if (isHappy) {
      c.fillStyle = '#ff5c93';
      c.beginPath();
      c.arc(cx, headY + 5, 6.5, 0, Math.PI);
      c.fill();
      c.strokeStyle = '#1e272e';
      c.lineWidth = 1.8;
      c.stroke();
    } else {
      c.strokeStyle = '#1e272e';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, headY + 4, 5, 0.2, Math.PI - 0.2);
      c.stroke();
    }

    // Animated Arms + Shaking Bottle
    const handX = cx + shake;
    const handY = bedY + 10 + Math.abs(shake) * 0.35;

    c.strokeStyle = '#f2efe9';
    c.lineWidth = 9;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx - 24, bedY + 4);
    c.lineTo(handX - 8, handY);
    c.moveTo(cx + 24, bedY + 4);
    c.lineTo(handX + 8, handY);
    c.stroke();

    // Bottle in hands
    c.save();
    c.translate(handX, handY);
    c.rotate(bottleAngle);
    c.fillStyle = '#7f3f24';
    c.strokeStyle = '#1f1815';
    c.lineWidth = 2;
    roundRect(c, -6, -18, 12, 26, 5);
    c.fill();
    c.stroke();
    // Gold cap / nozzle
    c.fillStyle = '#ffc857';
    roundRect(c, -4, -23, 8, 6, 2);
    c.fill();
    c.stroke();
    c.restore();

    // Comic shake motion lines when idle/shaking
    if (!isShooting) {
      c.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(handX - 18, handY - 6, 8, 2.3, 3.9);
      c.stroke();
      c.beginPath();
      c.arc(handX + 18, handY - 6, 8, -0.8, 0.8);
      c.stroke();
    } else {
      // Quick comic spray/zap beam from bottle to tap target
      const t = state.character.shootTimer / 0.22;
      c.strokeStyle = `rgba(255, 200, 87, ${t * 0.85})`;
      c.lineWidth = 5 * t + 1;
      c.beginPath();
      c.moveTo(handX, handY - 12);
      c.lineTo(state.character.targetX, state.character.targetY);
      c.stroke();
    }

    c.restore();
  }

  function drawCeilingFan(c, cx, cy, angle) {
    c.save();
    c.fillStyle = '#5f6b8e';
    c.fillRect(cx - 4, 0, 8, cy);
    const span = Math.cos(angle) * 58;
    c.fillStyle = 'rgba(170, 184, 220, 0.85)';
    c.beginPath();
    c.ellipse(cx - span * 0.55, cy + 2, Math.max(8, Math.abs(span) * 0.55), 4.5, 0, 0, Math.PI * 2);
    c.ellipse(cx + span * 0.55, cy + 2, Math.max(8, Math.abs(span) * 0.55), 4.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#8b97ba';
    c.beginPath();
    c.ellipse(cx, cy + 2, 12, 5, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawStarburst(c, cx, cy, spikes, outerR, innerR, fill, stroke) {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    c.beginPath();
    c.moveTo(cx, cy - outerR);
    for (let i = 0; i < spikes; i++) {
      c.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      c.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = stroke;
    c.stroke();
  }

  function drawMosquito(c, m) {
    const facingLeft = m.vx < 0;
    const urgentRatio = Math.max(0, 1 - m.age / m.lifeTime);

    c.save();
    c.translate(m.x, m.y);

    // Subtle urgency ring when close to escaping
    if (urgentRatio < 0.32) {
      c.strokeStyle = `rgba(255, 87, 104, ${0.45 + Math.sin(m.age * 20) * 0.35})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, m.spec.radius + 7, 0, Math.PI * 2 * urgentRatio * 3.1);
      c.stroke();
    }

    if (facingLeft) c.scale(-1, 1);

    // Flapping wings
    const flap = Math.sin(m.wingPhase) * 0.45;
    c.fillStyle = m.spec.wingColor;
    c.strokeStyle = 'rgba(126, 200, 227, 0.9)';
    c.lineWidth = 1.5;

    c.save();
    c.translate(-4, -8);
    c.rotate(-0.55 + flap);
    c.beginPath();
    c.ellipse(0, -10, 8, 16, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();

    c.save();
    c.translate(4, -9);
    c.rotate(0.45 - flap);
    c.beginPath();
    c.ellipse(0, -9, 7, 14, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();

    // Legs
    c.strokeStyle = '#15141f';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6, 10); c.lineTo(-15, 21);
    c.moveTo(0, 11); c.lineTo(-2, 24);
    c.moveTo(7, 10); c.lineTo(15, 21);
    c.stroke();

    // Striped abdomen
    c.fillStyle = m.hitFlash > 0 ? '#ffffff' : m.spec.bodyColor;
    c.beginPath();
    c.ellipse(-11, 5, 13, 8, 0.25, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#15141f';
    c.lineWidth = 2;
    c.stroke();

    // Head
    c.fillStyle = m.hitFlash > 0 ? '#ffffff' : m.spec.headColor;
    c.beginPath();
    c.arc(6, 0, 10, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    // Proboscis (stinger)
    c.fillStyle = '#ffd166';
    c.beginPath();
    c.moveTo(15, 1);
    c.lineTo(29, 5);
    c.lineTo(15, 5);
    c.closePath();
    c.fill();
    c.stroke();

    // Personality accessories
    if (m.type === 'bonus') {
      // Golden Crown
      c.fillStyle = '#ffd32a';
      c.beginPath();
      c.moveTo(0, -10);
      c.lineTo(3, -19);
      c.lineTo(7, -13);
      c.lineTo(11, -19);
      c.lineTo(13, -10);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (m.type === 'fast') {
      // Red sweatband
      c.fillStyle = '#ff3838';
      c.fillRect(-2, -9, 16, 4);
    }

    // Goofy cartoon eyes (or VIP sunglasses)
    if (m.type === 'rare') {
      c.fillStyle = '#111';
      c.fillRect(2, -7, 13, 6);
      c.strokeStyle = '#60d8e8';
      c.lineWidth = 1.5;
      c.strokeRect(2, -7, 13, 6);
    } else {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(7, -4, 5, 0, Math.PI * 2);
      c.arc(13, -3, 4.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(8.5, -4, 2, 0, Math.PI * 2);
      c.arc(14, -3, 1.8, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();
  }

  // Main Animation Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Event Listeners
  window.addEventListener('resize', resizeCanvas);
  canvas.addEventListener('pointerdown', handleCanvasPointerDown);

  btnPlay.addEventListener('click', startGame);
  btnPlayAgain.addEventListener('click', startGame);
  btnPauseRestart.addEventListener('click', startGame);
  btnPause.addEventListener('click', pauseGame);
  btnResume.addEventListener('click', resumeGame);

  function handleMuteToggle() {
    audio.unlock();
    audio.toggleMute();
    syncAudioUI();
  }

  function handleVolumeInput(e) {
    audio.unlock();
    audio.setVolume(Number(e.target.value) / 100);
    syncAudioUI();
  }

  btnMute.addEventListener('click', handleMuteToggle);
  startMuteBtn.addEventListener('click', handleMuteToggle);
  pauseMuteBtn.addEventListener('click', handleMuteToggle);
  startVol.addEventListener('input', handleVolumeInput);
  pauseVol.addEventListener('input', handleVolumeInput);

  // Keyboard accessibility (Space/Enter to start/resume, P/Escape to pause, M to mute)
  window.addEventListener('keydown', e => {
    if (e.key === 'm' || e.key === 'M') {
      handleMuteToggle();
    } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (state.mode === 'playing') pauseGame();
      else if (state.mode === 'paused') resumeGame();
    }
  });

  // Pause automatically when tab is hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'playing') {
      pauseGame();
    }
  });

  // Boot
  resizeCanvas();
  syncAudioUI();
  updateHUD();
  requestAnimationFrame(loop);
})();
