(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});

  const PALETTES = {
    lagoon: {
      id: 'lagoon',
      name: 'Aqua Lagoon',
      tailA: [0.06, 0.88, 0.78],
      tailB: [0.16, 0.64, 0.96],
      fin: [0.24, 0.94, 0.88],
      hair: [1.0, 0.48, 0.36],
      hairTip: [1.0, 0.80, 0.44],
      top: [1.0, 0.64, 0.78],
      clip: [1.0, 0.86, 0.30],
      sparkle: [0.42, 1.0, 0.94]
    },
    sunset: {
      id: 'sunset',
      name: 'Coral Sunset',
      tailA: [1.0, 0.46, 0.36],
      tailB: [1.0, 0.74, 0.22],
      fin: [1.0, 0.86, 0.32],
      hair: [0.68, 0.34, 0.78],
      hairTip: [1.0, 0.58, 0.82],
      top: [0.28, 0.92, 0.84],
      clip: [1.0, 0.90, 0.42],
      sparkle: [1.0, 0.82, 0.44]
    },
    berry: {
      id: 'berry',
      name: 'Berry Blossom',
      tailA: [0.98, 0.38, 0.68],
      tailB: [0.58, 0.44, 0.98],
      fin: [0.64, 0.94, 1.0],
      hair: [1.0, 0.82, 0.34],
      hairTip: [1.0, 0.95, 0.68],
      top: [0.98, 0.68, 0.88],
      clip: [0.30, 0.96, 0.86],
      sparkle: [1.0, 0.62, 0.88]
    },
    rainbow: {
      id: 'rainbow',
      name: 'Prism Pearl',
      tailA: [0.22, 0.94, 0.78],
      tailB: [1.0, 0.52, 0.78],
      fin: [1.0, 0.90, 0.44],
      hair: [0.30, 0.82, 0.98],
      hairTip: [0.98, 0.64, 0.98],
      top: [1.0, 0.82, 0.42],
      clip: [1.0, 0.48, 0.64],
      sparkle: [1.0, 0.94, 0.58]
    }
  };

  class MermaidController {
    constructor(glCtx) {
      this.glCtx = glCtx;
      this.paletteKey = 'lagoon';
      this.palette = PALETTES.lagoon;
      this.meshes = null;

      this.pos = [0, 4.8, 0];
      this.targetX = 0;
      this.targetY = 4.8;
      this.velX = 0;
      this.velY = 0;
      this.forwardSpeed = 9.4;

      this.yaw = 0;
      this.pitch = 0;
      this.roll = 0;
      this.turnBend = 0;
      this.pitchBend = 0;
      this.swimPhase = 0;
      this.shimmerBoost = 0;

      // Joyful twirl & arch boost state
      this.twirlTimer = 0;
      this.twirlDuration = 1.0;
      this.twirlDir = 1;
      this.archBoostTimer = 0;

      // Steering input state
      this.keys = { left: false, right: false, up: false, down: false };
      this.pointerActive = false;
      this.pointerNdcX = 0;
      this.pointerNdcY = 0;
      this.joyX = 0;
      this.joyY = 0;
      this.joyActive = false;
      this.hasSteered = false;

      // Reusable matrices
      this.modelMat = ML.Math.mat4.create();
      this.armMat = ML.Math.mat4.create();
      this.localArm = ML.Math.mat4.create();
      this.bubbleAccum = 0;

      this.buildMeshes();
    }

    buildMeshes() {
      if (this.meshes) {
        Object.values(this.meshes).forEach((m) => this.glCtx.deleteMesh(m));
      }
      const raw = ML.Geometry.buildMermaidMeshes(this.palette);
      this.meshes = {
        body: this.glCtx.createMesh(raw.body),
        hair: this.glCtx.createMesh(raw.hair),
        armL: this.glCtx.createMesh(raw.armL),
        armR: this.glCtx.createMesh(raw.armR),
        ruffle: this.glCtx.createMesh(raw.ruffle),
        tail: this.glCtx.createMesh(raw.tail)
      };
    }

    setPalette(key) {
      if (!PALETTES[key]) return;
      this.paletteKey = key;
      this.palette = PALETTES[key];
      this.buildMeshes();
      this.shimmerBoost = 1.0;
    }

    triggerTwirl() {
      if (this.twirlTimer > 0.15) return false;
      this.twirlTimer = this.twirlDuration;
      this.twirlDir *= -1;
      this.shimmerBoost = Math.max(this.shimmerBoost, 0.85);
      return true;
    }

    triggerArchBoost() {
      this.archBoostTimer = 1.5;
      this.shimmerBoost = 1.0;
    }

    triggerCollectShimmer() {
      this.shimmerBoost = Math.max(this.shimmerBoost, 0.72);
    }

    setPointerInput(clientX, clientY, width, height, isTouch) {
      const nx = ML.Math.clamp((clientX / Math.max(1, width)) * 2 - 1, -1, 1);
      // Center pointer vertically slightly higher on touch so finger never hides mermaid
      const offsetY = isTouch ? -0.18 : 0.0;
      const ny = ML.Math.clamp(1 - (clientY / Math.max(1, height)) * 2 - offsetY, -1, 1);
      this.pointerNdcX = nx;
      this.pointerNdcY = ny;
      this.pointerActive = true;
      this.hasSteered = true;
    }

    setJoystickInput(x, y, active) {
      this.joyX = ML.Math.clamp(x, -1, 1);
      this.joyY = ML.Math.clamp(y, -1, 1);
      this.joyActive = !!active;
      if (this.joyActive) {
        this.pointerActive = false;
        this.hasSteered = true;
      }
    }

    resetInputs() {
      this.keys.left = false;
      this.keys.right = false;
      this.keys.up = false;
      this.keys.down = false;
      this.pointerActive = false;
      this.joyActive = false;
      this.joyX = 0;
      this.joyY = 0;
    }

    resetForNewGame() {
      this.pos[0] = 0;
      this.pos[1] = 4.8;
      this.pos[2] = 0;
      this.targetX = 0;
      this.targetY = 4.8;
      this.velX = 0;
      this.velY = 0;
      this.forwardSpeed = 9.4;
      this.yaw = 0;
      this.pitch = 0;
      this.roll = 0;
      this.totalRoll = 0;
      this.turnBend = 0;
      this.pitchBend = 0;
      this.twirlTimer = 0;
      this.archBoostTimer = 0;
      this.shimmerBoost = 0.65;
      this.hasSteered = false;
      this.resetInputs();
    }

    update(dt, time, isPlaying, particleSystem) {
      const M = ML.Math;

      if (!isPlaying) {
        // Gentle figure-eight swimming preview over the live ocean
        this.targetX = Math.sin(time * 0.42) * 5.2;
        this.targetY = 5.1 + Math.cos(time * 0.65) * 1.25;
      } else {
        const keyX = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
        const keyY = (this.keys.up ? 1 : 0) - (this.keys.down ? 1 : 0);

        if (keyX !== 0 || keyY !== 0) {
          this.pointerActive = false;
          this.hasSteered = true;
          this.targetX = M.clamp(this.targetX + keyX * 15.5 * dt, -20.0, 20.0);
          this.targetY = M.clamp(this.targetY + keyY * 11.5 * dt, -1.0, 12.2);
        } else if (this.joyActive) {
          this.targetX = M.clamp(this.targetX + this.joyX * 16.5 * dt, -20.0, 20.0);
          this.targetY = M.clamp(this.targetY + this.joyY * 12.2 * dt, -1.0, 12.2);
        } else if (this.pointerActive) {
          this.targetX = M.clamp(this.pointerNdcX * 18.5, -20.0, 20.0);
          this.targetY = M.clamp(5.4 + this.pointerNdcY * 5.6, -1.0, 12.2);
        }
      }

      // Soft buoyant floor & ceiling boundaries
      const floorHere = Math.max(
        M.seafloorHeight(this.pos[0], this.pos[2]),
        M.seafloorHeight(this.pos[0], this.pos[2] - 2.2)
      );
      const minY = floorHere + 1.95;
      const maxY = 12.2;
      this.targetY = M.clamp(this.targetY, minY, maxY);

      // Smooth spring-damped steering velocity
      const prevX = this.pos[0];
      const prevY = this.pos[1];

      const nextX = M.damp(this.pos[0], this.targetX, 4.2, dt);
      const nextY = M.damp(this.pos[1], this.targetY, 4.2, dt);

      this.velX = M.damp(this.velX, (nextX - prevX) / Math.max(dt, 0.001), 9.0, dt);
      this.velY = M.damp(this.velY, (nextY - prevY) / Math.max(dt, 0.001), 9.0, dt);

      this.pos[0] = nextX;
      this.pos[1] = Math.max(minY - 0.15, Math.min(maxY, nextY));

      // Forward cruise speed + joyful twirl / arch surge
      let boostAdd = 0;
      if (this.twirlTimer > 0) {
        this.twirlTimer = Math.max(0, this.twirlTimer - dt);
        const p = 1 - this.twirlTimer / this.twirlDuration;
        boostAdd += Math.sin(p * Math.PI) * 5.6;
      }
      if (this.archBoostTimer > 0) {
        this.archBoostTimer = Math.max(0, this.archBoostTimer - dt);
        boostAdd += Math.min(1, this.archBoostTimer) * 3.8;
      }

      const desiredSpeed = (isPlaying ? 9.6 : 7.6) + boostAdd;
      this.forwardSpeed = M.damp(this.forwardSpeed, desiredSpeed, 4.5, dt);
      this.pos[2] -= this.forwardSpeed * dt;

      // Right-handed Euler orientations (negative yaw turns right +X; positive pitch noses up +Y; negative roll banks right)
      const desiredYaw = M.clamp(-this.velX * 0.044, -0.52, 0.52);
      const desiredPitch = M.clamp(this.velY * 0.052, -0.44, 0.44);
      const bankRoll = M.clamp(-this.velX * 0.048, -0.42, 0.42);

      let twirlRoll = 0;
      if (this.twirlTimer > 0) {
        const p = 1 - this.twirlTimer / this.twirlDuration;
        // Smooth ease-in-out 360 degree barrel roll
        const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        twirlRoll = eased * Math.PI * 2 * this.twirlDir;
      }

      this.yaw = M.damp(this.yaw, desiredYaw, 7.0, dt);
      this.pitch = M.damp(this.pitch, desiredPitch, 7.0, dt);
      this.roll = M.damp(this.roll, bankRoll, 7.0, dt);
      this.totalRoll = this.roll + twirlRoll;

      this.turnBend = M.damp(this.turnBend, M.clamp(this.velX * 0.075, -0.85, 0.85), 6.5, dt);
      this.pitchBend = M.damp(this.pitchBend, M.clamp(this.velY * 0.065, -0.65, 0.65), 6.5, dt);

      const kickFreq = 4.6 + boostAdd * 0.55;
      this.swimPhase += kickFreq * dt;
      this.shimmerBoost = Math.max(0, this.shimmerBoost - dt * 0.85);

      M.mat4.composeYawPitchRoll(this.modelMat, this.pos, this.yaw, this.pitch, this.totalRoll, null);

      // Emit delicate iridescent tail bubbles (and extra sparkle confetti during twirl!)
      if (particleSystem) {
        const rate = this.twirlTimer > 0 ? 52 : 14;
        this.bubbleAccum += dt * rate;

        // World position near fluke tail tip (+2.4 behind mermaid along rotated axis)
        const sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
        const tailDist = 2.45;
        const kickY = Math.sin(this.swimPhase - 4.2) * 0.38;
        const tipX = this.pos[0] + sinY * tailDist - this.turnBend * 0.55;
        const tipY = this.pos[1] + kickY - Math.sin(this.pitch) * tailDist;
        const tipZ = this.pos[2] + cosY * tailDist;

        while (this.bubbleAccum >= 1) {
          this.bubbleAccum -= 1;
          particleSystem.spawnBubble(
            tipX + M.randRange(-0.42, 0.42),
            tipY + M.randRange(-0.22, 0.22),
            tipZ + M.randRange(-0.25, 0.25),
            M.randRange(0.06, 0.16),
            this.palette.sparkle
          );
          if (this.twirlTimer > 0 && Math.random() < 0.65) {
            particleSystem.spawnSparkle(
              this.pos[0] + M.randRange(-0.85, 0.85),
              this.pos[1] + M.randRange(-0.55, 0.55),
              this.pos[2] + M.randRange(-0.4, 1.5),
              this.palette.sparkle,
              M.randRange(0.16, 0.30)
            );
          }
        }
      }
    }

    draw(glCtx, proj, view, cameraPos, time, fogColor, fogDensity) {
      const gl = glCtx.gl;
      const worldProg = glCtx.programs.world;
      const tailProg = glCtx.programs.tail;
      const wu = worldProg.uniforms;
      const tu = tailProg.uniforms;

      // 1. Draw solid upper mermaid parts with world shader
      gl.useProgram(worldProg.program);
      gl.uniformMatrix4fv(wu.uProj, false, proj);
      gl.uniformMatrix4fv(wu.uView, false, view);
      gl.uniform1f(wu.uTime, time);
      gl.uniform3fv(wu.uCameraPos, cameraPos);
      gl.uniform3fv(wu.uFogColor, fogColor);
      gl.uniform1f(wu.uFogDensity, fogDensity);
      gl.uniform3f(wu.uTint, 1, 1, 1);
      gl.uniform3f(wu.uEmissive, 0.04, 0.04, 0.04);
      gl.uniform1f(wu.uSpecStrength, 0.38);
      gl.uniform1f(wu.uCausticsStrength, 0.24);
      gl.uniform1f(wu.uSwayAmp, 0.0);
      gl.uniform1f(wu.uSwayFreq, 2.2);
      gl.uniform1f(wu.uSwayPhase, 0.0);
      gl.uniform3fv(wu.uRimColor, this.palette.sparkle);
      gl.uniform1f(wu.uRimStrength, 0.28);
      gl.uniform1f(wu.uStarDots, 0.0);
      gl.uniform1f(wu.uAlpha, 1.0);

      // Torso, head, seashell top, pearl strap
      gl.uniform3f(wu.uEmissive, 0.08, 0.06, 0.05);
      gl.uniformMatrix4fv(wu.uModel, false, this.modelMat);
      glCtx.bindMesh(worldProg, this.meshes.body);
      glCtx.drawMesh(this.meshes.body);

      // Flowing hair ribbons (gentle current wave + warm color preservation)
      gl.uniform3f(wu.uEmissive, this.palette.hair[0] * 0.22, this.palette.hair[1] * 0.22, this.palette.hair[2] * 0.22);
      gl.uniform1f(wu.uSwayAmp, 0.12);
      gl.uniform1f(wu.uSwayFreq, 4.2);
      gl.uniform1f(wu.uSpecStrength, 0.35);
      glCtx.bindMesh(worldProg, this.meshes.hair);
      glCtx.drawMesh(this.meshes.hair);

      // Graceful arms attached to left/right shoulders
      gl.uniform3f(wu.uEmissive, 0.07, 0.05, 0.04);
      gl.uniform1f(wu.uSwayAmp, 0.0);
      gl.uniform1f(wu.uSpecStrength, 0.24);
      const armSwing = Math.sin(this.swimPhase * 0.5) * 0.14;

      // Left arm
      ML.Math.mat4.identity(this.localArm);
      ML.Math.mat4.translate(this.localArm, this.localArm, [-0.23, 0.12, -0.56]);
      ML.Math.mat4.rotateX(this.localArm, this.localArm, armSwing);
      ML.Math.mat4.rotateY(this.localArm, this.localArm, 0.12 + Math.cos(this.swimPhase * 0.5) * 0.08);
      ML.Math.mat4.multiply(this.armMat, this.modelMat, this.localArm);
      gl.uniformMatrix4fv(wu.uModel, false, this.armMat);
      glCtx.bindMesh(worldProg, this.meshes.armL);
      glCtx.drawMesh(this.meshes.armL);

      // Right arm
      ML.Math.mat4.identity(this.localArm);
      ML.Math.mat4.translate(this.localArm, this.localArm, [0.23, 0.12, -0.56]);
      ML.Math.mat4.rotateX(this.localArm, this.localArm, -armSwing);
      ML.Math.mat4.rotateY(this.localArm, this.localArm, -0.12 - Math.cos(this.swimPhase * 0.5) * 0.08);
      ML.Math.mat4.multiply(this.armMat, this.modelMat, this.localArm);
      gl.uniformMatrix4fv(wu.uModel, false, this.armMat);
      glCtx.bindMesh(worldProg, this.meshes.armR);
      glCtx.drawMesh(this.meshes.armR);

      // Scalloped waist hip ruffle
      gl.uniformMatrix4fv(wu.uModel, false, this.modelMat);
      gl.uniform1f(wu.uSwayAmp, 0.08);
      gl.uniform1f(wu.uSpecStrength, 0.55);
      glCtx.bindMesh(worldProg, this.meshes.ruffle);
      glCtx.drawMesh(this.meshes.ruffle);

      // 2. Draw continuous iridescent tail + forked crescent fluke
      gl.useProgram(tailProg.program);
      gl.uniformMatrix4fv(tu.uProj, false, proj);
      gl.uniformMatrix4fv(tu.uView, false, view);
      gl.uniformMatrix4fv(tu.uModel, false, this.modelMat);
      gl.uniform1f(tu.uTime, time);
      gl.uniform3fv(tu.uCameraPos, cameraPos);
      gl.uniform3fv(tu.uFogColor, fogColor);
      gl.uniform1f(tu.uFogDensity, fogDensity);
      gl.uniform1f(tu.uSwimPhase, this.swimPhase);
      gl.uniform1f(tu.uTurnBend, this.turnBend);
      gl.uniform1f(tu.uPitchBend, this.pitchBend);
      gl.uniform3fv(tu.uTailColorA, this.palette.tailA);
      gl.uniform3fv(tu.uTailColorB, this.palette.tailB);
      gl.uniform3fv(tu.uFinColor, this.palette.fin);
      gl.uniform1f(tu.uShimmerBoost, this.shimmerBoost);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      glCtx.bindMesh(tailProg, this.meshes.tail);
      glCtx.drawMesh(this.meshes.tail);
      gl.disable(gl.BLEND);
    }
  }

  ML.PALETTES = PALETTES;
  ML.MermaidController = MermaidController;
})(window);
