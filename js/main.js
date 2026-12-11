(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});
  const PALETTE_STORAGE_KEY = 'mermaid_lagoon_palette';

  function init() {
    const canvas = document.getElementById('game-canvas');
    const welcomeOverlay = document.getElementById('welcome-overlay');
    const webglFallback = document.getElementById('webgl-fallback');
    const hud = document.getElementById('hud');
    const shellPill = document.getElementById('shell-pill');
    const starPill = document.getElementById('star-pill');
    const shellCountEl = document.getElementById('shell-count');
    const starCountEl = document.getElementById('star-count');
    const zoneBanner = document.getElementById('zone-banner');
    const milestoneToast = document.getElementById('milestone-toast');
    const controlHint = document.getElementById('control-hint');

    const btnPlay = document.getElementById('btn-play');
    const btnPalette = document.getElementById('btn-palette');
    const btnSound = document.getElementById('btn-sound');
    const btnHelp = document.getElementById('btn-help');
    const btnTwirl = document.getElementById('btn-twirl');
    const iconSoundOn = document.getElementById('icon-sound-on');
    const iconSoundOff = document.getElementById('icon-sound-off');
    const palettePopover = document.getElementById('palette-popover');
    const helpPopover = document.getElementById('help-popover');
    const swatchButtons = Array.from(document.querySelectorAll('.swatch-btn[data-palette]'));

    const webglOk = ML.GL.init(canvas);
    if (!webglOk) {
      welcomeOverlay.classList.add('hidden');
      webglFallback.classList.remove('hidden');
      global.__MERMAID_GAME__ = { webglActive: false, state: 'fallback' };
      return;
    }

    const mermaid = new ML.MermaidController(ML.GL);
    const world = new ML.OceanWorld(ML.GL);

    let isPlaying = false;
    let shellCount = 0;
    let starCount = 0;
    let comboIndex = 0;
    let nextMilestone = 10;
    let hintDismissed = false;
    let hintTimer = 0;
    let bannerTimer = null;
    let toastTimer = null;

    // Restore saved palette preference if available
    try {
      const saved = global.localStorage.getItem(PALETTE_STORAGE_KEY);
      if (saved && ML.PALETTES[saved]) {
        applyPalette(saved, false);
      }
    } catch (_err) {
      // Ignore storage access errors in private browsing
    }

    function applyPalette(key, playSound = true) {
      if (!ML.PALETTES[key]) return;
      mermaid.setPalette(key);
      for (let i = 0; i < swatchButtons.length; i++) {
        const btn = swatchButtons[i];
        btn.classList.toggle('active', btn.dataset.palette === key);
      }
      try {
        global.localStorage.setItem(PALETTE_STORAGE_KEY, key);
      } catch (_err) {
        // Ignore storage write errors
      }
      if (playSound && isPlaying) {
        ML.Audio.playStarPickup(comboIndex++);
      }
    }

    function showZoneBanner(text) {
      zoneBanner.textContent = text;
      zoneBanner.classList.add('visible');
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => {
        zoneBanner.classList.remove('visible');
      }, 3400);
    }

    function showMilestoneToast(text) {
      milestoneToast.textContent = text;
      milestoneToast.classList.remove('hidden');
      // Force reflow so CSS transition plays cleanly
      void milestoneToast.offsetWidth;
      milestoneToast.classList.add('visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        milestoneToast.classList.remove('visible');
        setTimeout(() => {
          if (!milestoneToast.classList.contains('visible')) {
            milestoneToast.classList.add('hidden');
          }
        }, 380);
      }, 2800);
    }

    function popPill(pillEl) {
      pillEl.classList.remove('pop');
      void pillEl.offsetWidth;
      pillEl.classList.add('pop');
    }

    function closePopovers() {
      palettePopover.classList.add('hidden');
      helpPopover.classList.add('hidden');
      btnPalette.setAttribute('aria-expanded', 'false');
      btnHelp.setAttribute('aria-expanded', 'false');
      btnPalette.classList.remove('active');
      btnHelp.classList.remove('active');
    }

    function toggleSound() {
      ML.Audio.resume();
      const nextMuted = !ML.Audio.isMuted();
      ML.Audio.setMuted(nextMuted);
      btnSound.setAttribute('aria-pressed', nextMuted ? 'true' : 'false');
      iconSoundOn.classList.toggle('hidden', nextMuted);
      iconSoundOff.classList.toggle('hidden', !nextMuted);
    }

    function doTwirl() {
      if (!isPlaying) return;
      if (mermaid.triggerTwirl()) {
        ML.Audio.playTwirl();
        world.particles.spawnRipple(mermaid.pos[0], mermaid.pos[1], mermaid.pos[2], mermaid.palette.sparkle, 0.7);
      }
    }

    // ==================== Event Listeners ====================

    btnPlay.addEventListener('click', () => {
      if (isPlaying) return;
      isPlaying = true;
      ML.Audio.init();
      ML.Audio.resume();

      welcomeOverlay.classList.add('leaving');
      setTimeout(() => welcomeOverlay.classList.add('hidden'), 460);

      hud.classList.remove('hidden');
      btnTwirl.classList.remove('hidden');
      controlHint.classList.remove('hidden');
      showZoneBanner(world.currentBiomeName);
    });

    swatchButtons.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applyPalette(btn.dataset.palette, true);
        if (isPlaying) {
          closePopovers();
        }
      });
    });

    btnPalette.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = palettePopover.classList.contains('hidden');
      closePopovers();
      if (willOpen) {
        palettePopover.classList.remove('hidden');
        btnPalette.setAttribute('aria-expanded', 'true');
        btnPalette.classList.add('active');
      }
    });

    btnHelp.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = helpPopover.classList.contains('hidden');
      closePopovers();
      if (willOpen) {
        helpPopover.classList.remove('hidden');
        btnHelp.setAttribute('aria-expanded', 'true');
        btnHelp.classList.add('active');
      }
    });

    btnSound.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSound();
    });

    btnTwirl.addEventListener('click', (e) => {
      e.stopPropagation();
      doTwirl();
    });

    // Pointer & Touch Swimming Controls
    let pointerDownPos = null;
    let activeTouchId = null;

    canvas.addEventListener('pointerdown', (e) => {
      closePopovers();
      if (!isPlaying) return;
      ML.Audio.resume();
      pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      if (e.pointerType === 'touch') {
        activeTouchId = e.pointerId;
        mermaid.setPointerInput(e.clientX, e.clientY, global.innerWidth, global.innerHeight, true);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isPlaying) return;
      if (e.pointerType === 'touch') {
        if (activeTouchId === e.pointerId) {
          mermaid.setPointerInput(e.clientX, e.clientY, global.innerWidth, global.innerHeight, true);
        }
      } else {
        mermaid.setPointerInput(e.clientX, e.clientY, global.innerWidth, global.innerHeight, false);
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && activeTouchId === e.pointerId) {
        activeTouchId = null;
      }
      if (!isPlaying || !pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const elapsed = performance.now() - pointerDownPos.time;
      if (dist < 14 && elapsed < 320) {
        doTwirl();
      }
      pointerDownPos = null;
    });

    canvas.addEventListener('pointercancel', () => {
      activeTouchId = null;
      pointerDownPos = null;
    });

    // Keyboard Swimming Controls
    function setKeyState(code, down) {
      switch (code) {
        case 'ArrowLeft':
        case 'KeyA':
          mermaid.keys.left = down;
          return true;
        case 'ArrowRight':
        case 'KeyD':
          mermaid.keys.right = down;
          return true;
        case 'ArrowUp':
        case 'KeyW':
          mermaid.keys.up = down;
          return true;
        case 'ArrowDown':
        case 'KeyS':
          mermaid.keys.down = down;
          return true;
        default:
          return false;
      }
    }

    global.addEventListener('keydown', (e) => {
      if (setKeyState(e.code, true)) {
        if (isPlaying) e.preventDefault();
        return;
      }
      if (e.code === 'Space') {
        if (isPlaying) {
          e.preventDefault();
          doTwirl();
        }
      } else if (e.code === 'KeyM') {
        toggleSound();
      } else if (e.code === 'Escape') {
        closePopovers();
      }
    });

    global.addEventListener('keyup', (e) => {
      setKeyState(e.code, false);
    });

    global.addEventListener('resize', () => {
      ML.GL.resize();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        ML.Audio.setPaused(true);
      } else {
        lastTs = 0;
        ML.Audio.setPaused(false);
      }
    });

    // ==================== Main Render & Game Loop ====================

    const proj = ML.Math.mat4.create();
    const view = ML.Math.mat4.create();
    const camPos = [0, 7.0, 7.0];
    const camTarget = [0, 5.2, -9.0];
    const camUp = [0, 1, 0];
    const billboardRight = [1, 0, 0];
    const billboardUp = [0, 1, 0];

    let simTime = 0;
    let lastTs = 0;
    let fpsSmooth = 60;

    const worldCallbacks = {
      onBiomeChange(name) {
        showZoneBanner(name);
      },
      onArchPass() {
        ML.Audio.playArchBoost();
        showZoneBanner('Coral Arch Glide!');
      },
      onCollect(item) {
        if (item.kind === 'star') {
          starCount += item.value;
          starCountEl.textContent = String(starCount);
          popPill(starPill);
          ML.Audio.playStarPickup(comboIndex++);
        } else {
          shellCount += item.value;
          shellCountEl.textContent = String(shellCount);
          popPill(shellPill);
          if (item.kind === 'pearl') {
            ML.Audio.playPearlPickup();
          } else {
            ML.Audio.playShellPickup(comboIndex++);
          }
        }

        const total = shellCount + starCount;
        if (total >= nextMilestone) {
          ML.Audio.playMilestone();
          showMilestoneToast(total + ' Ocean Treasures!');
          nextMilestone = total < 25 ? 25 : total < 50 ? 50 : total + 25;
        }
      }
    };

    // Expose read-only inspection state for debugging/verification
    global.__MERMAID_GAME__ = {
      get webglActive() { return true; },
      get state() { return isPlaying ? 'playing' : 'welcome'; },
      get shellCount() { return shellCount; },
      get starCount() { return starCount; },
      get palette() { return mermaid.paletteKey; },
      get biome() { return world.currentBiomeName; },
      get mermaidPos() { return mermaid.pos.slice(); },
      get fps() { return Math.round(fpsSmooth); }
    };

    function frame(ts) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) * 0.001, 0.05);
      lastTs = ts;
      if (dt > 0.0001) {
        fpsSmooth = ML.Math.damp(fpsSmooth, 1 / dt, 4, dt);
      }

      simTime += dt;

      if (isPlaying && !hintDismissed) {
        hintTimer += dt;
        if (mermaid.hasSteered && hintTimer > 3.5 || hintTimer > 11) {
          hintDismissed = true;
          controlHint.classList.add('fade-out');
        }
      }

      ML.Audio.update(dt, isPlaying);
      mermaid.update(dt, simTime, isPlaying, world.particles);
      world.update(dt, simTime, mermaid, isPlaying, worldCallbacks);

      // Smoothly trailing 3D camera behind and slightly above the mermaid
      const M = ML.Math;
      const desiredCamX = mermaid.pos[0] * 0.88;
      const minCamY = M.seafloorHeight(desiredCamX, mermaid.pos[2] + 6.8) + 1.5;
      const desiredCamY = M.clamp(mermaid.pos[1] + 2.25, minCamY, 14.2);
      const desiredCamZ = mermaid.pos[2] + 6.9;

      camPos[0] = M.damp(camPos[0], desiredCamX, 5.2, dt);
      camPos[1] = M.damp(camPos[1], desiredCamY, 5.2, dt);
      camPos[2] = desiredCamZ;

      camTarget[0] = M.damp(camTarget[0], mermaid.pos[0] + mermaid.velX * 0.14, 6.5, dt);
      camTarget[1] = M.damp(camTarget[1], mermaid.pos[1] + 0.42 + mermaid.velY * 0.08, 6.5, dt);
      camTarget[2] = mermaid.pos[2] - 8.5;

      M.mat4.perspective(proj, (56 * Math.PI) / 180, ML.GL.aspect, 0.25, 165);
      M.mat4.lookAt(view, camPos, camTarget, camUp);

      billboardRight[0] = view[0];
      billboardRight[1] = view[4];
      billboardRight[2] = view[8];

      billboardUp[0] = view[1];
      billboardUp[1] = view[5];
      billboardUp[2] = view[9];

      world.draw(proj, view, camPos, billboardRight, billboardUp, mermaid, simTime, dt);

      global.requestAnimationFrame(frame);
    }

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
