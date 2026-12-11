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
    const btnPlayLabel = document.getElementById('btn-play-label');
    const btnEnd = document.getElementById('btn-end');
    const btnPalette = document.getElementById('btn-palette');
    const btnSound = document.getElementById('btn-sound');
    const btnHelp = document.getElementById('btn-help');
    const btnTwirl = document.getElementById('btn-twirl');
    const iconSoundOn = document.getElementById('icon-sound-on');
    const iconSoundOff = document.getElementById('icon-sound-off');
    const palettePopover = document.getElementById('palette-popover');
    const helpPopover = document.getElementById('help-popover');
    const swatchButtons = Array.from(document.querySelectorAll('.swatch-btn[data-palette]'));

    const sessionSummary = document.getElementById('session-summary');
    const summaryShells = document.getElementById('summary-shells');
    const summaryStars = document.getElementById('summary-stars');
    const touchJoystick = document.getElementById('touch-joystick');
    const joystickKnob = document.getElementById('joystick-knob');
    const touchGuide = document.getElementById('touch-guide');

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    }, false);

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
    let hasEndedOnce = false;
    let shellCount = 0;
    let starCount = 0;
    let comboIndex = 0;
    let nextMilestone = 10;
    let hintDismissed = false;
    let hintTimer = 0;
    let bannerTimer = null;
    let toastTimer = null;
    let welcomeHideTimer = null;

    let hasSeenTouch = false;
    let isTouchUI = false;
    let joyPointerId = null;
    let activeTouchId = null;
    let pointerDownPos = null;

    const proj = ML.Math.mat4.create();
    const view = ML.Math.mat4.create();
    const camPos = [0, 7.0, 7.0];
    const camTarget = [0, 5.2, -9.0];
    const camUp = [0, 1, 0];
    const billboardRight = [1, 0, 0];
    const billboardUp = [0, 1, 0];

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

    function syncTouchUI() {
      const coarse = global.matchMedia && global.matchMedia('(pointer: coarse)').matches;
      const maxTouch = global.navigator && global.navigator.maxTouchPoints > 0;
      const mobileSize = global.innerWidth <= 768 || global.innerHeight <= 450;
      isTouchUI = !!(hasSeenTouch || coarse || maxTouch || mobileSize);
      document.body.classList.toggle('touch-ui', isTouchUI);
      touchJoystick.classList.toggle('hidden', !(isPlaying && isTouchUI));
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

    function resetJoystickVisual() {
      joyPointerId = null;
      touchJoystick.classList.remove('active');
      joystickKnob.style.transform = 'translate3d(0px, 0px, 0)';
      mermaid.setJoystickInput(0, 0, false);
    }

    function showTouchGuide(x, y) {
      touchGuide.style.left = x + 'px';
      touchGuide.style.top = y + 'px';
      touchGuide.classList.remove('hidden');
    }

    function hideTouchGuide() {
      touchGuide.classList.add('hidden');
    }

    function startGame() {
      if (isPlaying) return;
      if (welcomeHideTimer) {
        clearTimeout(welcomeHideTimer);
        welcomeHideTimer = null;
      }
      ML.Audio.unlock();

      shellCount = 0;
      starCount = 0;
      comboIndex = 0;
      nextMilestone = 10;
      hintDismissed = false;
      hintTimer = 0;

      shellCountEl.textContent = '0';
      starCountEl.textContent = '0';

      mermaid.resetForNewGame();
      world.reset(0);
      camPos[0] = 0; camPos[1] = 7.0; camPos[2] = 7.0;
      camTarget[0] = 0; camTarget[1] = 5.2; camTarget[2] = -9.0;

      isPlaying = true;
      closePopovers();
      resetJoystickVisual();
      hideTouchGuide();

      welcomeOverlay.classList.add('leaving');
      welcomeHideTimer = setTimeout(() => {
        if (isPlaying) {
          welcomeOverlay.classList.add('hidden');
        }
      }, 440);

      hud.classList.remove('hidden');
      btnTwirl.classList.remove('hidden');
      controlHint.classList.remove('hidden');
      controlHint.classList.remove('fade-out');
      syncTouchUI();

      ML.Audio.playStartChime();
      showZoneBanner(world.currentBiomeName);
    }

    function endGame() {
      if (!isPlaying) return;
      isPlaying = false;
      hasEndedOnce = true;

      if (welcomeHideTimer) {
        clearTimeout(welcomeHideTimer);
        welcomeHideTimer = null;
      }
      if (bannerTimer) {
        clearTimeout(bannerTimer);
        bannerTimer = null;
      }
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }

      activeTouchId = null;
      pointerDownPos = null;
      resetJoystickVisual();
      hideTouchGuide();
      mermaid.resetInputs();
      closePopovers();

      hud.classList.add('hidden');
      btnTwirl.classList.add('hidden');
      touchJoystick.classList.add('hidden');
      controlHint.classList.add('hidden');
      milestoneToast.classList.remove('visible');
      milestoneToast.classList.add('hidden');
      zoneBanner.classList.remove('visible');

      summaryShells.textContent = String(shellCount);
      summaryStars.textContent = String(starCount);
      sessionSummary.classList.remove('hidden');
      btnPlayLabel.textContent = 'Start New Swim';

      welcomeOverlay.classList.remove('hidden');
      void welcomeOverlay.offsetWidth;
      welcomeOverlay.classList.remove('leaving');

      ML.Audio.playEndChime();
    }

    function toggleSound() {
      ML.Audio.unlock();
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

    syncTouchUI();

    global.addEventListener('touchstart', () => {
      if (!hasSeenTouch) {
        hasSeenTouch = true;
        syncTouchUI();
      }
    }, { passive: true });

    btnPlay.addEventListener('click', () => {
      startGame();
    });

    btnEnd.addEventListener('click', (e) => {
      e.stopPropagation();
      endGame();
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
      ML.Audio.unlock();
      doTwirl();
    });

    // Multi-touch Thumb Joystick Controls
    function updateJoystickFromClient(clientX, clientY) {
      const rect = touchJoystick.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.36;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR && dist > 0.001) {
        const s = maxR / dist;
        dx *= s;
        dy *= s;
      }
      joystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

      let nx = maxR > 0 ? dx / maxR : 0;
      let ny = maxR > 0 ? -dy / maxR : 0;
      if (Math.hypot(nx, ny) < 0.08) {
        nx = 0;
        ny = 0;
      }
      mermaid.setJoystickInput(nx, ny, true);
    }

    touchJoystick.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      closePopovers();
      if (!isPlaying) return;
      ML.Audio.unlock();
      if (e.pointerType === 'touch') {
        hasSeenTouch = true;
      }
      joyPointerId = e.pointerId;
      touchJoystick.classList.add('active');
      try {
        touchJoystick.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Ignore capture unsupported environments
      }
      updateJoystickFromClient(e.clientX, e.clientY);
    });

    touchJoystick.addEventListener('pointermove', (e) => {
      if (!isPlaying || e.pointerId !== joyPointerId) return;
      e.stopPropagation();
      updateJoystickFromClient(e.clientX, e.clientY);
    });

    function releaseJoystick(e) {
      if (e.pointerId !== joyPointerId) return;
      e.stopPropagation();
      resetJoystickVisual();
    }

    touchJoystick.addEventListener('pointerup', releaseJoystick);
    touchJoystick.addEventListener('pointercancel', releaseJoystick);
    touchJoystick.addEventListener('lostpointercapture', releaseJoystick);

    touchJoystick.addEventListener('touchstart', (e) => {
      e.preventDefault();
    }, { passive: false });

    touchJoystick.addEventListener('touchmove', (e) => {
      e.preventDefault();
    }, { passive: false });

    // Direct Canvas Pointer & Touch Drag Steering
    canvas.addEventListener('touchstart', (e) => {
      if (isPlaying) e.preventDefault();
    }, { passive: false });

    canvas.addEventListener('touchmove', (e) => {
      if (isPlaying) e.preventDefault();
    }, { passive: false });

    canvas.addEventListener('pointerdown', (e) => {
      closePopovers();
      if (!isPlaying) return;
      ML.Audio.unlock();
      if (e.pointerType === 'touch') {
        hasSeenTouch = true;
        syncTouchUI();
        activeTouchId = e.pointerId;
        pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
        showTouchGuide(e.clientX, e.clientY);
        mermaid.setPointerInput(e.clientX, e.clientY, global.innerWidth, global.innerHeight, true);
      } else {
        pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isPlaying) return;
      if (e.pointerType === 'touch') {
        if (activeTouchId === e.pointerId) {
          showTouchGuide(e.clientX, e.clientY);
          mermaid.setPointerInput(e.clientX, e.clientY, global.innerWidth, global.innerHeight, true);
        }
      } else {
        mermaid.setPointerInput(e.clientX, e.clientY, global.innerWidth, global.innerHeight, false);
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && activeTouchId === e.pointerId) {
        activeTouchId = null;
        hideTouchGuide();
      }
      if (!isPlaying || !pointerDownPos) return;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      const elapsed = performance.now() - pointerDownPos.time;
      if (dist < 14 && elapsed < 320) {
        doTwirl();
      }
      pointerDownPos = null;
    });

    canvas.addEventListener('pointercancel', (e) => {
      if (e.pointerType === 'touch' && activeTouchId === e.pointerId) {
        activeTouchId = null;
        hideTouchGuide();
      }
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

    function handleViewportResize() {
      ML.GL.resize();
      syncTouchUI();
    }

    global.addEventListener('resize', handleViewportResize);
    global.addEventListener('orientationchange', () => {
      setTimeout(handleViewportResize, 80);
    });
    if (global.visualViewport) {
      global.visualViewport.addEventListener('resize', handleViewportResize);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        ML.Audio.setPaused(true);
      } else {
        lastTs = 0;
        ML.Audio.setPaused(false);
      }
    });

    // ==================== Main Render & Game Loop ====================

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
      get touchUI() { return isTouchUI; },
      get hasEndedOnce() { return hasEndedOnce; },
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
        if ((mermaid.hasSteered && hintTimer > 3.5) || hintTimer > 11) {
          hintDismissed = true;
          controlHint.classList.add('fade-out');
        }
      }

      ML.Audio.update(dt, isPlaying);
      mermaid.update(dt, simTime, isPlaying, world.particles);
      world.update(dt, simTime, mermaid, isPlaying, worldCallbacks);

      // Smoothly trailing 3D camera, adapting FOV & distance cleanly for portrait iPhones
      const M = ML.Math;
      const aspect = ML.GL.aspect || 1;
      const portraitFactor = M.clamp((1.0 - aspect) / 0.55, 0, 1);
      const fovDeg = M.lerp(56, 74, portraitFactor);
      const camZOffset = M.lerp(6.9, 8.8, portraitFactor);
      const camYOffset = M.lerp(2.25, 2.75, portraitFactor);

      const desiredCamX = mermaid.pos[0] * 0.88;
      const minCamY = M.seafloorHeight(desiredCamX, mermaid.pos[2] + camZOffset) + 1.5;
      const desiredCamY = M.clamp(mermaid.pos[1] + camYOffset, minCamY, 14.4);
      const desiredCamZ = mermaid.pos[2] + camZOffset;

      camPos[0] = M.damp(camPos[0], desiredCamX, 5.2, dt);
      camPos[1] = M.damp(camPos[1], desiredCamY, 5.2, dt);
      camPos[2] = desiredCamZ;

      camTarget[0] = M.damp(camTarget[0], mermaid.pos[0] + mermaid.velX * 0.14, 6.5, dt);
      camTarget[1] = M.damp(camTarget[1], mermaid.pos[1] + 0.42 + mermaid.velY * 0.08, 6.5, dt);
      camTarget[2] = mermaid.pos[2] - 8.5;

      M.mat4.perspective(proj, (fovDeg * Math.PI) / 180, aspect, 0.25, 165);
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
