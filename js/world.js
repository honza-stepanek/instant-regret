(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});

  const BIOMES = [
    {
      name: 'Sunlit Coral Lagoon',
      fogColor: [0.06, 0.72, 0.83],
      surfaceTint: [0.24, 0.92, 0.96],
      beamColor: [0.76, 1.0, 0.96],
      sandColor: [1.0, 0.92, 0.72],
      bankColor: [0.96, 0.76, 0.74],
      kelpChance: 0.25,
      archChance: 0.26
    },
    {
      name: 'Emerald Kelp Meadow',
      fogColor: [0.05, 0.75, 0.74],
      surfaceTint: [0.26, 0.95, 0.88],
      beamColor: [0.78, 1.0, 0.90],
      sandColor: [0.98, 0.95, 0.76],
      bankColor: [0.74, 0.90, 0.78],
      kelpChance: 0.52,
      archChance: 0.24
    },
    {
      name: 'Rainbow Pearl Cove',
      fogColor: [0.10, 0.69, 0.88],
      surfaceTint: [0.36, 0.90, 1.0],
      beamColor: [0.84, 0.96, 1.0],
      sandColor: [1.0, 0.91, 0.84],
      bankColor: [0.96, 0.74, 0.90],
      kelpChance: 0.22,
      archChance: 0.28
    },
    {
      name: 'Golden Archway Reef',
      fogColor: [0.07, 0.73, 0.84],
      surfaceTint: [0.30, 0.96, 0.95],
      beamColor: [0.88, 1.0, 0.88],
      sandColor: [1.0, 0.91, 0.68],
      bankColor: [0.98, 0.80, 0.64],
      kelpChance: 0.30,
      archChance: 0.42
    }
  ];

  const CORAL_TINTS = [
    [1.0, 0.48, 0.58],
    [1.0, 0.66, 0.32],
    [1.0, 0.84, 0.34],
    [0.98, 0.52, 0.86],
    [0.34, 0.94, 0.82],
    [0.46, 0.82, 1.0]
  ];

  const SHELL_TINTS = [
    [1.0, 0.84, 0.90],
    [0.74, 0.98, 0.94],
    [1.0, 0.88, 0.72],
    [0.88, 0.80, 1.0]
  ];

  const STAR_TINTS = [
    [1.0, 0.88, 0.40],
    [1.0, 0.62, 0.44],
    [1.0, 0.56, 0.82]
  ];

  const FISH_TINTS = [
    [1.0, 0.58, 0.24],
    [0.32, 0.92, 0.98],
    [1.0, 0.82, 0.28],
    [1.0, 0.48, 0.78]
  ];

  class ParticleSystem {
    constructor(glCtx) {
      this.batch = new ML.ParticleBatch(glCtx, 680);
      this.particles = [];
      this.ambientMotes = [];
      this._initAmbientMotes();
    }

    _initAmbientMotes() {
      const M = ML.Math;
      for (let i = 0; i < 95; i++) {
        this.ambientMotes.push({
          ox: M.randRange(-28, 28),
          oy: M.randRange(0.8, 13.5),
          oz: M.randRange(-85, 8),
          size: M.randRange(0.08, 0.20),
          phase: M.randRange(0, Math.PI * 2),
          type: i % 4 === 0 ? 1 : 0,
          col: i % 3 === 0 ? [1.0, 0.96, 0.78] : [0.80, 1.0, 0.98]
        });
      }
    }

    spawnBubble(x, y, z, size = 0.12, tint = [0.82, 1.0, 1.0]) {
      if (this.particles.length >= 420) return;
      this.particles.push({
        x, y, z,
        vx: ML.Math.randRange(-0.4, 0.4),
        vy: ML.Math.randRange(1.1, 2.3),
        vz: ML.Math.randRange(-0.4, 0.4),
        life: 0,
        maxLife: ML.Math.randRange(1.2, 2.3),
        size,
        r: tint[0], g: tint[1], b: tint[2], a: 0.78,
        type: 0,
        spin: 0,
        spinVel: 0
      });
    }

    spawnSparkle(x, y, z, tint = [1.0, 0.92, 0.5], size = 0.26) {
      if (this.particles.length >= 440) return;
      this.particles.push({
        x, y, z,
        vx: ML.Math.randRange(-2.4, 2.4),
        vy: ML.Math.randRange(-1.2, 2.8),
        vz: ML.Math.randRange(-2.4, 2.4),
        life: 0,
        maxLife: ML.Math.randRange(0.45, 0.85),
        size,
        r: tint[0], g: tint[1], b: tint[2], a: 0.95,
        type: 1,
        spin: ML.Math.randRange(0, Math.PI),
        spinVel: ML.Math.randRange(-4, 4)
      });
    }

    spawnRipple(x, y, z, tint = [0.85, 1.0, 0.98], size = 0.34) {
      if (this.particles.length >= 450) return;
      this.particles.push({
        x, y, z,
        vx: 0, vy: 0.25, vz: 0,
        life: 0,
        maxLife: 0.48,
        size,
        r: tint[0], g: tint[1], b: tint[2], a: 0.56,
        type: 3,
        spin: 0,
        spinVel: 0,
        grow: 1.9
      });
    }

    spawnPickupBurst(x, y, z, tint) {
      this.spawnRipple(x, y, z, tint, 0.30);
      for (let i = 0; i < 12; i++) {
        this.spawnSparkle(x, y, z, i % 2 === 0 ? tint : [1.0, 0.96, 0.70], ML.Math.randRange(0.18, 0.30));
      }
      for (let i = 0; i < 9; i++) {
        this.spawnBubble(
          x + ML.Math.randRange(-0.38, 0.38),
          y + ML.Math.randRange(-0.38, 0.38),
          z + ML.Math.randRange(-0.38, 0.38),
          ML.Math.randRange(0.06, 0.14),
          tint
        );
      }
    }

    updateAndDraw(dt, time, mermaidZ, collectibles, proj, view, camRight, camUp) {
      this.batch.clear();

      // Update active dynamic particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.particles.splice(i, 1);
          continue;
        }
        const t = p.life / p.maxLife;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.spin += p.spinVel * dt;

        if (p.type === 0) {
          p.x += Math.sin(time * 4.5 + i) * 0.22 * dt;
        } else if (p.type === 3) {
          p.size += (p.grow || 1.9) * dt;
        }

        const fade = p.type === 1 ? Math.sin(t * Math.PI) : 1 - t * t;
        this.batch.push(p.x, p.y, p.z, p.r, p.g, p.b, p.a * fade, p.size, p.type, p.spin);
      }

      // Soft warm halos behind visible collectibles
      for (let i = 0; i < collectibles.length; i++) {
        const c = collectibles[i];
        if (c.collected) continue;
        const pulse = 0.92 + 0.12 * Math.sin(time * 3.0 + c.phase);
        const col = c.kind === 'star' ? [1.0, 0.90, 0.45] : c.kind === 'pearl' ? [1.0, 0.98, 0.88] : [1.0, 0.86, 0.92];
        const size = (c.kind === 'pearl' ? 1.55 : 1.05) * pulse;
        this.batch.push(c.x, c.y, c.z, col[0], col[1], col[2], 0.34, size, 2, 0);
      }

      // Gentle ambient sunlit sparkles/micro-bubbles drifting throughout the water volume
      const span = 95;
      for (let i = 0; i < this.ambientMotes.length; i++) {
        const m = this.ambientMotes[i];
        const offsetFromFront = (((mermaidZ + 10 - m.oz) % span) + span) % span;
        const wz = mermaidZ + 10 - offsetFromFront;
        const wx = m.ox + Math.sin(time * 0.45 + m.phase) * 0.8;
        const wy = m.oy + Math.cos(time * 0.65 + m.phase) * 0.45;
        const alpha = m.type === 1 ? (0.35 + 0.35 * Math.sin(time * 2.4 + m.phase)) : 0.42;
        this.batch.push(wx, wy, wz, m.col[0], m.col[1], m.col[2], alpha, m.size, m.type, time * 0.6 + m.phase);
      }

      this.batch.draw(proj, view, camRight, camUp);
    }
  }

  class OceanWorld {
    constructor(glCtx) {
      this.glCtx = glCtx;
      this.meshes = {};
      this.seafloorRaw = null;
      this.seafloorMesh = null;

      this.props = [];       // Static/swaying corals, kelp, anemones, arches
      this.collectibles = []; // Shells, sea stars, pearl clams
      this.creatures = [];   // Fish schools, sea turtles, jellyfish, manta rays
      this.vents = [];       // Floor bubble vent positions
      this.sunbeams = [];    // Pooled volumetric light shafts

      this.nextBandZ = 12;
      this.bandIndex = 0;
      this.lastArchIdx = -10;
      this.fogDensity = 0.0098;

      this.currentFog = [0.06, 0.72, 0.83];
      this.currentSurface = [0.24, 0.92, 0.96];
      this.currentBeam = [0.76, 1.0, 0.96];
      this.currentSand = [1.0, 0.94, 0.74];
      this.currentBank = [0.98, 0.78, 0.76];
      this.currentBiomeName = BIOMES[0].name;

      this.modelMat = ML.Math.mat4.create();
      this.particles = new ParticleSystem(glCtx);
      this.ventTimer = 0;

      this._buildStaticMeshes();
      this._initSunbeams();
      this.reset(0);
    }

    _buildStaticMeshes() {
      const G = ML.Geometry;
      this.meshes = {
        scallop: this.glCtx.createMesh(G.buildScallopShell()),
        conch: this.glCtx.createMesh(G.buildConchShell()),
        star: this.glCtx.createMesh(G.buildSeaStar()),
        pearlClam: this.glCtx.createMesh(G.buildPearlClam()),
        staghorn: this.glCtx.createMesh(G.buildStaghornCoral()),
        brain: this.glCtx.createMesh(G.buildBrainCoral()),
        table: this.glCtx.createMesh(G.buildTableCoral()),
        kelp: this.glCtx.createMesh(G.buildKelpFrond()),
        anemone: this.glCtx.createMesh(G.buildAnemone()),
        arch: this.glCtx.createMesh(G.buildRockArch()),
        fish: this.glCtx.createMesh(G.buildTropicalFish()),
        turtle: this.glCtx.createMesh(G.buildSeaTurtle()),
        jellyfish: this.glCtx.createMesh(G.buildJellyfish()),
        manta: this.glCtx.createMesh(G.buildMantaRay()),
        waterSurface: this.glCtx.createMesh(G.buildWaterSurfaceGrid(28, 28, 220)),
        sunbeam: this.glCtx.createMesh(G.buildSunbeamMesh())
      };

      this.seafloorRaw = G.buildSeafloorGrid(52, 60);
      this.seafloorMesh = this.glCtx.createMesh(this.seafloorRaw, true);
    }

    _initSunbeams() {
      for (let i = 0; i < 14; i++) {
        this.sunbeams.push({
          x: ML.Math.randRange(-26, 26),
          zOffset: -i * 10.5 - 6,
          scaleX: ML.Math.randRange(0.75, 1.35),
          rotZ: ML.Math.randRange(-0.18, -0.06),
          phase: ML.Math.randRange(0, Math.PI * 2)
        });
      }
    }

    reset(mermaidZ = 0) {
      this.props.length = 0;
      this.collectibles.length = 0;
      this.creatures.length = 0;
      this.vents.length = 0;
      this.nextBandZ = mermaidZ + 14;
      this.bandIndex = 0;
      this.lastArchIdx = -10;
      this._ensureStreamAhead(mermaidZ);
    }

    _getBiomeBlend(mermaidZ) {
      const dist = Math.max(0, -mermaidZ);
      const span = 180;
      const idxF = dist / span;
      const i0 = Math.floor(idxF) % BIOMES.length;
      const i1 = (i0 + 1) % BIOMES.length;
      const frac = idxF - Math.floor(idxF);
      const blend = ML.Math.smoothstep(0.72, 1.0, frac);

      const b0 = BIOMES[i0];
      const b1 = BIOMES[i1];
      for (let k = 0; k < 3; k++) {
        this.currentFog[k] = ML.Math.lerp(b0.fogColor[k], b1.fogColor[k], blend);
        this.currentSurface[k] = ML.Math.lerp(b0.surfaceTint[k], b1.surfaceTint[k], blend);
        this.currentBeam[k] = ML.Math.lerp(b0.beamColor[k], b1.beamColor[k], blend);
        this.currentSand[k] = ML.Math.lerp(b0.sandColor[k], b1.sandColor[k], blend);
        this.currentBank[k] = ML.Math.lerp(b0.bankColor[k], b1.bankColor[k], blend);
      }

      const activeBiome = blend > 0.5 ? b1 : b0;
      const changed = activeBiome.name !== this.currentBiomeName;
      this.currentBiomeName = activeBiome.name;
      return { biome: activeBiome, biomeChanged: changed };
    }

    _ensureStreamAhead(mermaidZ) {
      const horizonZ = mermaidZ - 142;
      while (this.nextBandZ > horizonZ) {
        this._spawnReefBand(this.nextBandZ, this.bandIndex);
        this.nextBandZ -= 21;
        this.bandIndex++;
      }

      const cullBehindZ = mermaidZ + 24;
      this.props = this.props.filter((p) => p.z < cullBehindZ);
      this.collectibles = this.collectibles.filter((c) => !c.collected && c.z < cullBehindZ);
      this.creatures = this.creatures.filter((cr) => cr.z < cullBehindZ + 12 && cr.z > mermaidZ - 165);
      this.vents = this.vents.filter((v) => v.z < cullBehindZ);
    }

    _spawnReefBand(z, idx) {
      const M = ML.Math;
      const rng = M.seededRandom(idx * 7919 + 1337);
      const biome = BIOMES[Math.floor((Math.max(0, -z) / 180)) % BIOMES.length];

      // 1. Scenic outer canyon coral reefs + occasional central seabed corals
      const clusterCount = 7;
      for (let i = 0; i < clusterCount; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const isEdge = i < 5;
        const x = isEdge
          ? side * (11.5 + rng() * 20.0)
          : (rng() - 0.5) * 20.0;
        const pz = z + (rng() - 0.5) * 15.0;
        const py = M.seafloorHeight(x, pz) - 0.14;

        let type = 'staghorn';
        const roll = rng();
        if (roll < biome.kelpChance) {
          type = 'kelp';
        } else if (roll < biome.kelpChance + 0.25) {
          type = 'staghorn';
        } else if (roll < biome.kelpChance + 0.48) {
          type = 'brain';
        } else if (roll < biome.kelpChance + 0.72) {
          type = 'table';
        } else {
          type = 'anemone';
        }

        const scale = type === 'kelp'
          ? (isEdge ? 1.15 + rng() * 0.55 : 0.72 + rng() * 0.25)
          : (isEdge ? 1.1 + rng() * 0.95 : 0.65 + rng() * 0.4);

        const tint = type === 'kelp'
          ? [0.78 + rng() * 0.24, 0.95 + rng() * 0.12, 0.8 + rng() * 0.2]
          : CORAL_TINTS[Math.floor(rng() * CORAL_TINTS.length)];

        this.props.push({
          type,
          x,
          y: py,
          z: pz,
          rotY: rng() * Math.PI * 2,
          scale,
          tint,
          phase: rng() * Math.PI * 2
        });
      }

      // 2. Occasional Grand Coral Rock Archway to swim joyfully through!
      let archX = null;
      let archY = null;
      if (idx >= 2 && idx - this.lastArchIdx >= 3 && (idx % 4 === 2 || rng() < biome.archChance)) {
        this.lastArchIdx = idx;
        archX = (rng() - 0.5) * 11.0;
        const floorY = M.seafloorHeight(archX, z);
        archY = floorY - 0.35;
        this.props.push({
          type: 'arch',
          x: archX,
          y: archY,
          z,
          rotY: (rng() - 0.5) * 0.36,
          scale: 1.0,
          tint: [1.0, 0.96, 0.94],
          phase: rng() * 6.28,
          passed: false
        });
      }

      // 3. Inviting Collectibles (Seashells & Sea Stars — clear, well above seabed)
      if (archX !== null) {
        // Grand celebration arc of mixed shells & sea stars leading right through the arch!
        for (let k = -2; k <= 2; k++) {
          const cx = archX + k * 0.95;
          const cz = z + k * 2.8;
          const cy = Math.max(M.seafloorHeight(cx, cz) + 2.2, archY + 4.4 + Math.cos(k * 0.55) * 1.1);
          const isStar = Math.abs(k) % 2 === 1;
          this._pushCollectible(isStar ? 'star' : (k === 0 ? 'conch' : 'scallop'), cx, cy, cz, rng);
        }
      } else {
        const pattern = idx % 3;
        const centerX = (rng() - 0.5) * 18.0;
        const baseAlt = 4.2 + rng() * 4.4;

        if (pattern === 0) {
          // Graceful sweeping ribbon of 5 shells
          for (let k = 0; k < 5; k++) {
            const cz = z + 6 - k * 3.4;
            const cx = M.clamp(centerX + Math.sin(k * 0.8 + idx) * 4.2, -16, 16);
            const cy = Math.max(M.seafloorHeight(cx, cz) + 2.0, Math.min(11.0, baseAlt + Math.sin(k * 0.7) * 1.2));
            this._pushCollectible(k % 2 === 0 ? 'scallop' : 'conch', cx, cy, cz, rng);
          }
        } else if (pattern === 1) {
          // Joyful rainbow arc of 5 sea stars
          for (let k = 0; k < 5; k++) {
            const cz = z + 5 - k * 3.1;
            const cx = M.clamp(centerX + (k - 2) * 1.75, -16, 16);
            const arc = Math.sin((k / 4) * Math.PI) * 2.5;
            const cy = Math.max(M.seafloorHeight(cx, cz) + 2.1, Math.min(11.2, baseAlt - 0.8 + arc));
            this._pushCollectible('star', cx, cy, cz, rng);
          }
        } else {
          // Alternating cluster of shells & stars
          for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2;
            const cx = M.clamp(centerX + Math.cos(ang) * 3.4, -16, 16);
            const cz = z + Math.sin(ang) * 3.8;
            const cy = Math.max(M.seafloorHeight(cx, cz) + 2.1, Math.min(11.0, baseAlt + Math.sin(ang) * 1.4));
            this._pushCollectible(k % 2 === 0 ? 'star' : 'scallop', cx, cy, cz, rng);
          }
        }
      }

      // Bonus Giant Pearl Clam perched on sand every 3 bands!
      if (idx % 3 === 2) {
        const px = (rng() - 0.5) * 16.0;
        const pz = z - 7.5;
        const py = M.seafloorHeight(px, pz) + 0.95;
        this.collectibles.push({
          kind: 'pearl',
          x: px,
          y: py,
          baseY: py,
          z: pz,
          rotY: rng() * 0.6 - 0.3,
          spinSpeed: 0.45,
          tint: [1.0, 0.96, 0.98],
          phase: rng() * Math.PI * 2,
          magnetizing: false,
          collected: false,
          value: 3
        });
      }

      // 4. Floor bubble vent every 2nd band
      if (idx % 2 === 0) {
        const vx = (rng() - 0.5) * 22.0;
        const vz = z - 4.0;
        this.vents.push({ x: vx, y: M.seafloorHeight(vx, vz) + 0.25, z: vz });
      }

      // 5. Peaceful Marine Wildlife (Fish school, Sea Turtles, Jellyfish, Manta Rays)
      if (idx % 2 === 0) {
        const schoolX = (rng() - 0.5) * 22.0;
        const schoolY = 3.2 + rng() * 6.0;
        const dir = rng() < 0.5 ? -1 : 1;
        const tint = FISH_TINTS[Math.floor(rng() * FISH_TINTS.length)];
        const fishCount = 6;
        for (let f = 0; f < fishCount; f++) {
          this.creatures.push({
            kind: 'fish',
            x: schoolX + (rng() - 0.5) * 4.5,
            y: schoolY + (rng() - 0.5) * 2.2,
            z: z + (rng() - 0.5) * 6.5,
            vx: dir * (1.8 + rng() * 1.1),
            vy: 0,
            vz: -1.4 - rng() * 1.4,
            scale: 0.85 + rng() * 0.45,
            tint,
            phase: rng() * Math.PI * 2
          });
        }
      }

      if (idx % 3 === 0) {
        const dir = rng() < 0.5 ? -1 : 1;
        this.creatures.push({
          kind: 'turtle',
          x: -dir * 13.0,
          y: 4.5 + rng() * 4.5,
          z: z - 5.0,
          vx: dir * 2.1,
          vy: 0,
          vz: -1.8,
          scale: 1.05 + rng() * 0.3,
          tint: [1.0, 1.0, 1.0],
          phase: rng() * Math.PI * 2
        });
      }

      if (idx % 3 === 1) {
        for (let j = 0; j < 2; j++) {
          this.creatures.push({
            kind: 'jellyfish',
            x: (rng() - 0.5) * 22.0,
            y: 5.5 + rng() * 4.8,
            z: z - j * 7.0,
            vx: (rng() - 0.5) * 0.5,
            vy: 0.3,
            vz: -0.4,
            scale: 0.9 + rng() * 0.45,
            tint: j % 2 === 0 ? [1.0, 0.85, 0.98] : [0.78, 0.96, 1.0],
            phase: rng() * Math.PI * 2
          });
        }
      }

      if (idx % 5 === 2) {
        const dir = rng() < 0.5 ? -1 : 1;
        this.creatures.push({
          kind: 'manta',
          x: -dir * 14.0,
          y: 9.2 + rng() * 2.4,
          z: z - 8.0,
          vx: dir * 2.4,
          vy: 0,
          vz: -2.4,
          scale: 1.15,
          tint: [1.0, 1.0, 1.0],
          phase: rng() * Math.PI * 2
        });
      }
    }

    _pushCollectible(kind, x, y, z, rng) {
      const tint = kind === 'star'
        ? STAR_TINTS[Math.floor(rng() * STAR_TINTS.length)]
        : SHELL_TINTS[Math.floor(rng() * SHELL_TINTS.length)];
      this.collectibles.push({
        kind,
        x,
        y,
        baseY: y,
        z,
        rotY: rng() * Math.PI * 2,
        spinSpeed: kind === 'star' ? 1.05 : 0.9,
        tint,
        phase: rng() * Math.PI * 2,
        magnetizing: false,
        collected: false,
        value: 1
      });
    }

    _updateSeafloorGeometry(mermaidX, mermaidZ) {
      const grid = this.seafloorRaw;
      const cols = grid.cols;
      const rows = grid.rows;
      const pos = grid.positions;
      const nrm = grid.normals;
      const col = grid.colors;

      const spanX = 128;
      const spanZ = 160;
      const stepX = spanX / cols;
      const stepZ = spanZ / rows;

      // Snap grid sampling coordinates to world step increments so terrain waves never swim or shimmer!
      const snapX = Math.floor(mermaidX / stepX) * stepX - spanX * 0.5;
      const snapZ = Math.floor(mermaidZ / stepZ) * stepZ + 28;

      const M = ML.Math;
      let idx = 0;
      for (let r = 0; r <= rows; r++) {
        const wz = snapZ - r * stepZ;
        for (let c = 0; c <= cols; c++) {
          const wx = snapX + c * stepX;
          const wy = M.seafloorHeight(wx, wz);
          const n = M.seafloorNormal(wx, wz);

          pos[idx] = wx;
          pos[idx + 1] = wy;
          pos[idx + 2] = wz;

          nrm[idx] = n[0];
          nrm[idx + 1] = n[1];
          nrm[idx + 2] = n[2];

          const bankMix = M.smoothstep(17, 36, Math.abs(wx));
          const duneHighlight = M.clamp((wy + 2.2) * 0.12, 0, 0.14);
          col[idx] = Math.min(1, M.lerp(this.currentSand[0], this.currentBank[0], bankMix) + duneHighlight);
          col[idx + 1] = Math.min(1, M.lerp(this.currentSand[1], this.currentBank[1], bankMix) + duneHighlight * 0.8);
          col[idx + 2] = Math.min(1, M.lerp(this.currentSand[2], this.currentBank[2], bankMix) + duneHighlight * 0.5);

          idx += 3;
        }
      }

      this.glCtx.updateMeshPositions(this.seafloorMesh, pos, nrm);
      const gl = this.glCtx.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.seafloorMesh.colorBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, col);
    }

    update(dt, time, mermaid, isPlaying, callbacks) {
      const M = ML.Math;
      const { biome, biomeChanged } = this._getBiomeBlend(mermaid.pos[2]);
      if (biomeChanged && isPlaying && callbacks && callbacks.onBiomeChange) {
        callbacks.onBiomeChange(biome.name);
      }

      this._ensureStreamAhead(mermaid.pos[2]);
      this._updateSeafloorGeometry(mermaid.pos[0], mermaid.pos[2]);

      // Recycle volumetric sunbeams smoothly ahead of mermaid
      for (let i = 0; i < this.sunbeams.length; i++) {
        const sb = this.sunbeams[i];
        const worldZ = sb.zOffset;
        if (worldZ > mermaid.pos[2] + 18) {
          sb.zOffset -= 147;
          sb.x = M.randRange(-26, 26);
        }
      }

      // Emit rising floor vent bubbles
      this.ventTimer -= dt;
      if (this.ventTimer <= 0) {
        this.ventTimer = 0.24;
        for (let i = 0; i < this.vents.length; i++) {
          const v = this.vents[i];
          if (Math.abs(v.z - mermaid.pos[2]) < 75) {
            this.particles.spawnBubble(
              v.x + M.randRange(-0.4, 0.4),
              v.y,
              v.z + M.randRange(-0.4, 0.4),
              M.randRange(0.11, 0.22),
              [0.86, 1.0, 1.0]
            );
          }
        }
      }

      // Update gentle wildlife
      for (let i = 0; i < this.creatures.length; i++) {
        const cr = this.creatures[i];
        cr.x += cr.vx * dt;
        cr.z += cr.vz * dt;
        if (cr.kind === 'jellyfish') {
          cr.y += Math.sin(time * 2.2 + cr.phase) * 0.45 * dt;
        } else {
          cr.y += Math.sin(time * 1.4 + cr.phase) * 0.25 * dt;
        }
        if (cr.x > 26) cr.vx = -Math.abs(cr.vx);
        if (cr.x < -26) cr.vx = Math.abs(cr.vx);
      }

      // Arch pass-through check
      for (let i = 0; i < this.props.length; i++) {
        const p = this.props[i];
        if (p.type === 'arch' && !p.passed && mermaid.pos[2] < p.z) {
          p.passed = true;
          const dx = Math.abs(mermaid.pos[0] - p.x);
          const dy = mermaid.pos[1] - p.y;
          if (dx < 6.4 && dy > 0.2 && dy < 8.6) {
            mermaid.triggerArchBoost();
            this.particles.spawnPickupBurst(mermaid.pos[0], mermaid.pos[1], mermaid.pos[2], [0.5, 1.0, 0.94]);
            if (isPlaying && callbacks && callbacks.onArchPass) {
              callbacks.onArchPass();
            }
          }
        }
      }

      // Update collectibles & magnetic joyful collection
      const mx = mermaid.pos[0];
      const my = mermaid.pos[1];
      const mz = mermaid.pos[2] - 0.5;

      for (let i = 0; i < this.collectibles.length; i++) {
        const c = this.collectibles[i];
        if (c.collected) continue;

        c.rotY += c.spinSpeed * dt;
        if (!c.magnetizing) {
          c.y = c.baseY + Math.sin(time * 2.2 + c.phase) * 0.28;
        }

        if (!isPlaying) continue;

        const dist = M.vec3.dist([mx, my, mz], [c.x, c.y, c.z]);
        if (dist < 5.6) {
          c.magnetizing = true;
        }

        if (c.magnetizing) {
          c.x = M.damp(c.x, mx, 10.5, dt);
          c.y = M.damp(c.y, my, 10.5, dt);
          c.z = M.damp(c.z, mz, 10.5, dt);

          if (Math.random() < 0.45) {
            this.particles.spawnSparkle(c.x, c.y, c.z, c.tint, 0.18);
          }

          if (M.vec3.dist([mx, my, mz], [c.x, c.y, c.z]) < 2.1) {
            c.collected = true;
            mermaid.triggerCollectShimmer();
            this.particles.spawnPickupBurst(c.x, c.y, c.z, c.tint);
            if (callbacks && callbacks.onCollect) {
              callbacks.onCollect(c);
            }
          }
        }
      }
    }

    draw(proj, view, cameraPos, camRight, camUp, mermaid, time, dt) {
      const gl = this.glCtx.gl;
      const fog = this.currentFog;
      gl.clearColor(fog[0], fog[1], fog[2], 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const worldProg = this.glCtx.programs.world;
      const wu = worldProg.uniforms;
      gl.useProgram(worldProg.program);
      gl.uniformMatrix4fv(wu.uProj, false, proj);
      gl.uniformMatrix4fv(wu.uView, false, view);
      gl.uniform1f(wu.uTime, time);
      gl.uniform3fv(wu.uCameraPos, cameraPos);
      gl.uniform3fv(wu.uFogColor, fog);
      gl.uniform1f(wu.uFogDensity, this.fogDensity);
      gl.uniform1f(wu.uAlpha, 1.0);

      // 1. Draw sunlit seafloor
      ML.Math.mat4.identity(this.modelMat);
      gl.uniformMatrix4fv(wu.uModel, false, this.modelMat);
      gl.uniform3f(wu.uTint, 1, 1, 1);
      gl.uniform3f(wu.uEmissive, 0.02, 0.03, 0.03);
      gl.uniform1f(wu.uSpecStrength, 0.12);
      gl.uniform1f(wu.uCausticsStrength, 0.62);
      gl.uniform1f(wu.uSwayAmp, 0.0);
      gl.uniform1f(wu.uSwayFreq, 1.0);
      gl.uniform1f(wu.uSwayPhase, 0.0);
      gl.uniform3f(wu.uRimColor, 0.5, 0.95, 1.0);
      gl.uniform1f(wu.uRimStrength, 0.08);
      gl.uniform1f(wu.uStarDots, 0.0);
      this.glCtx.bindMesh(worldProg, this.seafloorMesh);
      this.glCtx.drawMesh(this.seafloorMesh);

      // 2. Draw coral reef props & arches
      for (let i = 0; i < this.props.length; i++) {
        const p = this.props[i];
        const mesh = this.meshes[p.type];
        if (!mesh) continue;

        ML.Math.mat4.composeYawPitchRoll(this.modelMat, [p.x, p.y, p.z], p.rotY, 0, 0, [p.scale, p.scale, p.scale]);
        gl.uniformMatrix4fv(wu.uModel, false, this.modelMat);
        gl.uniform3fv(wu.uTint, p.tint);
        gl.uniform3f(wu.uEmissive, 0.04, 0.04, 0.04);
        gl.uniform1f(wu.uSpecStrength, p.type === 'arch' ? 0.15 : 0.25);
        gl.uniform1f(wu.uCausticsStrength, 0.42);
        gl.uniform1f(wu.uSwayAmp, p.type === 'kelp' ? 0.42 : p.type === 'anemone' ? 0.18 : 0.0);
        gl.uniform1f(wu.uSwayFreq, p.type === 'kelp' ? 1.55 : 2.3);
        gl.uniform1f(wu.uSwayPhase, p.phase);
        gl.uniform1f(wu.uRimStrength, 0.14);
        gl.uniform1f(wu.uStarDots, 0.0);

        this.glCtx.bindMesh(worldProg, mesh);
        this.glCtx.drawMesh(mesh);
      }

      // 3. Draw Collectibles (Seashells, Sea Stars, Giant Pearl Clams)
      for (let i = 0; i < this.collectibles.length; i++) {
        const c = this.collectibles[i];
        if (c.collected) continue;

        const meshKey = c.kind === 'pearl' ? 'pearlClam' : c.kind;
        const mesh = this.meshes[meshKey];
        if (!mesh) continue;

        const scl = c.kind === 'pearl' ? 1.35 : c.kind === 'star' ? 1.12 : 1.18;
        const tiltX = c.kind === 'pearl' ? 0 : 0.22;
        ML.Math.mat4.composeYawPitchRoll(this.modelMat, [c.x, c.y, c.z], c.rotY, tiltX, 0, [scl, scl, scl]);
        gl.uniformMatrix4fv(wu.uModel, false, this.modelMat);
        gl.uniform3fv(wu.uTint, c.tint);
        gl.uniform3f(wu.uEmissive, 0.14, 0.13, 0.12);
        gl.uniform1f(wu.uSpecStrength, 0.72);
        gl.uniform1f(wu.uCausticsStrength, 0.48);
        gl.uniform1f(wu.uSwayAmp, 0.0);
        gl.uniform3f(wu.uRimColor, 1.0, 0.96, 0.78);
        gl.uniform1f(wu.uRimStrength, 0.45);
        gl.uniform1f(wu.uStarDots, c.kind === 'star' ? 1.0 : 0.0);

        this.glCtx.bindMesh(worldProg, mesh);
        this.glCtx.drawMesh(mesh);
      }

      // 4. Draw Marine Wildlife (opaque fish, turtles, manta rays first; translucent jellyfish after)
      for (let pass = 0; pass < 2; pass++) {
        const drawJelly = pass === 1;
        if (drawJelly) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.uniform1f(wu.uAlpha, 0.80);
        }
        for (let i = 0; i < this.creatures.length; i++) {
          const cr = this.creatures[i];
          if ((cr.kind === 'jellyfish') !== drawJelly) continue;
          const mesh = this.meshes[cr.kind];
          if (!mesh) continue;

          // Face along swimming velocity (-Z forward convention)
          const headingYaw = cr.kind === 'jellyfish'
            ? time * 0.25 + cr.phase
            : Math.atan2(-cr.vx, -cr.vz);
          ML.Math.mat4.composeYawPitchRoll(this.modelMat, [cr.x, cr.y, cr.z], headingYaw, 0, 0, [cr.scale, cr.scale, cr.scale]);
          gl.uniformMatrix4fv(wu.uModel, false, this.modelMat);
          gl.uniform3fv(wu.uTint, cr.tint);
          gl.uniform3f(wu.uEmissive, drawJelly ? 0.28 : 0.06, drawJelly ? 0.24 : 0.06, drawJelly ? 0.34 : 0.06);
          gl.uniform1f(wu.uSpecStrength, 0.45);
          gl.uniform1f(wu.uCausticsStrength, 0.36);
          gl.uniform1f(wu.uSwayAmp, cr.kind === 'fish' ? 0.26 : cr.kind === 'turtle' ? 0.24 : cr.kind === 'manta' ? 0.34 : 0.32);
          gl.uniform1f(wu.uSwayFreq, cr.kind === 'fish' ? 8.5 : cr.kind === 'jellyfish' ? 2.4 : 3.2);
          gl.uniform1f(wu.uSwayPhase, cr.phase);
          gl.uniform3f(wu.uRimColor, 0.72, 0.98, 1.0);
          gl.uniform1f(wu.uRimStrength, drawJelly ? 0.55 : 0.24);
          gl.uniform1f(wu.uStarDots, 0.0);

          this.glCtx.bindMesh(worldProg, mesh);
          this.glCtx.drawMesh(mesh);
        }
        if (drawJelly) {
          gl.disable(gl.BLEND);
          gl.uniform1f(wu.uAlpha, 1.0);
        }
      }

      // 5. Draw Overhead Shimmering Ocean Surface
      const waterProg = this.glCtx.programs.water;
      const wsu = waterProg.uniforms;
      gl.useProgram(waterProg.program);
      ML.Math.mat4.identity(this.modelMat);
      ML.Math.mat4.translate(this.modelMat, this.modelMat, [mermaid.pos[0], 15.6, mermaid.pos[2] - 42]);
      gl.uniformMatrix4fv(wsu.uProj, false, proj);
      gl.uniformMatrix4fv(wsu.uView, false, view);
      gl.uniformMatrix4fv(wsu.uModel, false, this.modelMat);
      gl.uniform1f(wsu.uTime, time);
      gl.uniform3fv(wsu.uCameraPos, cameraPos);
      gl.uniform3fv(wsu.uFogColor, fog);
      gl.uniform3fv(wsu.uSurfaceTint, this.currentSurface);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.glCtx.bindMesh(waterProg, this.meshes.waterSurface);
      this.glCtx.drawMesh(this.meshes.waterSurface);
      gl.disable(gl.BLEND);

      // 6. Draw Mermaid Hero
      mermaid.draw(this.glCtx, proj, view, cameraPos, time, fog, this.fogDensity);

      // 7. Draw Additive Volumetric Sunbeams
      const beamProg = this.glCtx.programs.sunbeam;
      const bu = beamProg.uniforms;
      gl.useProgram(beamProg.program);
      gl.uniformMatrix4fv(bu.uProj, false, proj);
      gl.uniformMatrix4fv(bu.uView, false, view);
      gl.uniform1f(bu.uTime, time);
      gl.uniform3fv(bu.uCameraPos, cameraPos);
      gl.uniform3fv(bu.uBeamColor, this.currentBeam);
      gl.uniform1f(bu.uIntensity, 0.14);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      this.glCtx.bindMesh(beamProg, this.meshes.sunbeam);

      for (let i = 0; i < this.sunbeams.length; i++) {
        const sb = this.sunbeams[i];
        ML.Math.mat4.composeYawPitchRoll(
          this.modelMat,
          [sb.x, -2.5, sb.zOffset],
          0,
          0,
          sb.rotZ,
          [sb.scaleX, 1.0, sb.scaleX]
        );
        gl.uniformMatrix4fv(bu.uModel, false, this.modelMat);
        this.glCtx.drawMesh(this.meshes.sunbeam);
      }

      gl.depthMask(true);
      gl.disable(gl.BLEND);

      // 8. Draw Bubbles, Twinkling Sparkles, Collectible Halos & Water Rings
      this.particles.updateAndDraw(
        dt,
        time,
        mermaid.pos[2],
        this.collectibles,
        proj,
        view,
        camRight,
        camUp
      );
    }
  }

  ML.OceanWorld = OceanWorld;
})(window);
