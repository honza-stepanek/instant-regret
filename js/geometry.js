(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});

  class GeoBuilder {
    constructor(withUv = false) {
      this.withUv = withUv;
      this.positions = [];
      this.normals = [];
      this.colors = [];
      this.extra = [];
      this.uvs = withUv ? [] : null;
      this.indices = [];
    }

    get vertexCount() {
      return this.positions.length / 3;
    }

    addVertex(px, py, pz, nx, ny, nz, r, g, b, ex = 0, ey = 0, u = 0, v = 0) {
      const idx = this.vertexCount;
      this.positions.push(px, py, pz);
      this.normals.push(nx, ny, nz);
      this.colors.push(r, g, b);
      this.extra.push(ex, ey);
      if (this.withUv) {
        this.uvs.push(u, v);
      }
      return idx;
    }

    addTri(a, b, c) {
      this.indices.push(a, b, c);
    }

    addQuad(a, b, c, d) {
      this.indices.push(a, b, c, a, c, d);
    }

    computeSmoothNormals() {
      const nCount = this.positions.length;
      const acc = new Float32Array(nCount);
      const pos = this.positions;
      const idx = this.indices;

      for (let i = 0; i < idx.length; i += 3) {
        const ia = idx[i] * 3;
        const ib = idx[i + 1] * 3;
        const ic = idx[i + 2] * 3;

        const abx = pos[ib] - pos[ia];
        const aby = pos[ib + 1] - pos[ia + 1];
        const abz = pos[ib + 2] - pos[ia + 2];

        const acx = pos[ic] - pos[ia];
        const acy = pos[ic + 1] - pos[ia + 1];
        const acz = pos[ic + 2] - pos[ia + 2];

        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;

        acc[ia] += nx; acc[ia + 1] += ny; acc[ia + 2] += nz;
        acc[ib] += nx; acc[ib + 1] += ny; acc[ib + 2] += nz;
        acc[ic] += nx; acc[ic + 1] += ny; acc[ic + 2] += nz;
      }

      for (let i = 0; i < nCount; i += 3) {
        const len = Math.hypot(acc[i], acc[i + 1], acc[i + 2]);
        if (len > 1e-6) {
          this.normals[i] = acc[i] / len;
          this.normals[i + 1] = acc[i + 1] / len;
          this.normals[i + 2] = acc[i + 2] / len;
        }
      }
    }

    build() {
      const out = {
        positions: new Float32Array(this.positions),
        normals: new Float32Array(this.normals),
        colors: new Float32Array(this.colors),
        extra: new Float32Array(this.extra),
        indices: new Uint16Array(this.indices)
      };
      if (this.withUv) {
        out.uvs = new Float32Array(this.uvs);
      }
      return out;
    }
  }

  function addEllipsoid(b, cx, cy, cz, rx, ry, rz, segU, segV, colorFn, extraFn) {
    const start = b.vertexCount;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);

      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);

        const lx = sp * ct;
        const ly = cp;
        const lz = sp * st;

        const px = cx + lx * rx;
        const py = cy + ly * ry;
        const pz = cz + lz * rz;

        let nx = lx / Math.max(rx, 0.001);
        let ny = ly / Math.max(ry, 0.001);
        let nz = lz / Math.max(rz, 0.001);
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;

        const col = colorFn(u, v, px, py, pz);
        const ex = extraFn ? extraFn(u, v, px, py, pz) : [0, 0];
        b.addVertex(px, py, pz, nx, ny, nz, col[0], col[1], col[2], ex[0], ex[1], u, v);
      }
    }

    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = start + iv * row + iu;
        const c = a + row;
        b.addQuad(a, c, c + 1, a + 1);
      }
    }
  }

  function addTube(b, points, radii, segs, colorFn, extraFn, capStart = true, capEnd = true) {
    const rings = points.length;
    if (rings < 2) return;
    const start = b.vertexCount;
    const tangents = [];

    for (let i = 0; i < rings; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[Math.min(rings - 1, i + 1)];
      let tx = p1[0] - p0[0];
      let ty = p1[1] - p0[1];
      let tz = p1[2] - p0[2];
      const len = Math.hypot(tx, ty, tz) || 1;
      tangents.push([tx / len, ty / len, tz / len]);
    }

    // Parallel transport frame to prevent twisting along curves
    let ref = Math.abs(tangents[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let normal = ML.Math.vec3.normalize(ML.Math.vec3.cross(tangents[0], ref));
    let binormal = ML.Math.vec3.normalize(ML.Math.vec3.cross(tangents[0], normal));

    for (let i = 0; i < rings; i++) {
      const t = i / (rings - 1);
      const tan = tangents[i];
      if (i > 0) {
        // Re-orthogonalize normal against new tangent
        const dot = normal[0] * tan[0] + normal[1] * tan[1] + normal[2] * tan[2];
        normal = ML.Math.vec3.normalize([
          normal[0] - tan[0] * dot,
          normal[1] - tan[1] * dot,
          normal[2] - tan[2] * dot
        ]);
        binormal = ML.Math.vec3.normalize(ML.Math.vec3.cross(tan, normal));
      }

      const rad = radii[i];
      const rx = Array.isArray(rad) ? rad[0] : rad;
      const ry = Array.isArray(rad) ? rad[1] : rad;
      const p = points[i];

      for (let j = 0; j <= segs; j++) {
        const u = j / segs;
        const ang = u * Math.PI * 2;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);

        const dirX = normal[0] * cs * rx + binormal[0] * sn * ry;
        const dirY = normal[1] * cs * rx + binormal[1] * sn * ry;
        const dirZ = normal[2] * cs * rx + binormal[2] * sn * ry;

        const px = p[0] + dirX;
        const py = p[1] + dirY;
        const pz = p[2] + dirZ;

        const nrm = ML.Math.vec3.normalize([
          normal[0] * cs / Math.max(rx, 0.001) + binormal[0] * sn / Math.max(ry, 0.001),
          normal[1] * cs / Math.max(rx, 0.001) + binormal[1] * sn / Math.max(ry, 0.001),
          normal[2] * cs / Math.max(rx, 0.001) + binormal[2] * sn / Math.max(ry, 0.001)
        ]);

        const col = colorFn(t, u, px, py, pz);
        const ex = extraFn ? extraFn(t, u, px, py, pz) : [0, 0];
        b.addVertex(px, py, pz, nrm[0], nrm[1], nrm[2], col[0], col[1], col[2], ex[0], ex[1], u, t);
      }
    }

    const row = segs + 1;
    for (let i = 0; i < rings - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const a = start + i * row + j;
        const c = a + row;
        b.addQuad(a, c, c + 1, a + 1);
      }
    }

    if (capStart) {
      const p0 = points[0];
      const t0 = tangents[0];
      const c0 = colorFn(0, 0.5, p0[0], p0[1], p0[2]);
      const e0 = extraFn ? extraFn(0, 0.5, p0[0], p0[1], p0[2]) : [0, 0];
      const centerIdx = b.addVertex(p0[0], p0[1], p0[2], -t0[0], -t0[1], -t0[2], c0[0], c0[1], c0[2], e0[0], e0[1], 0.5, 0);
      for (let j = 0; j < segs; j++) {
        b.addTri(centerIdx, start + j + 1, start + j);
      }
    }

    if (capEnd) {
      const last = rings - 1;
      const p1 = points[last];
      const t1 = tangents[last];
      const c1 = colorFn(1, 0.5, p1[0], p1[1], p1[2]);
      const e1 = extraFn ? extraFn(1, 0.5, p1[0], p1[1], p1[2]) : [0, 0];
      const centerIdx = b.addVertex(p1[0], p1[1], p1[2], t1[0], t1[1], t1[2], c1[0], c1[1], c1[2], e1[0], e1[1], 0.5, 1);
      const ringStart = start + last * row;
      for (let j = 0; j < segs; j++) {
        b.addTri(centerIdx, ringStart + j, ringStart + j + 1);
      }
    }
  }

  // ==================== COLLECTIBLE MESHES ====================

  function buildScallopShell() {
    // Upright fan-shaped bivalve shell facing camera along +Z/-Z, tilted playfully
    const b = new GeoBuilder();
    const uSegs = 28;
    const vSegs = 14;
    const ribCount = 9;

    // Build front + back convex shell faces so it has full 3D thickness
    for (let side = -1; side <= 1; side += 2) {
      const start = b.vertexCount;
      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs; // 0 = hinge bottom, 1 = scalloped outer rim
        for (let iu = 0; iu <= uSegs; iu++) {
          const u = iu / uSegs; // 0..1 across fan angle
          const fanAngle = (u - 0.5) * Math.PI * 0.88;
          const scallopWave = 1.0 + 0.045 * Math.cos(u * Math.PI * 2 * ribCount);
          const radius = (0.14 + 0.72 * v) * scallopWave;

          const x = Math.sin(fanAngle) * radius;
          const y = -0.34 + Math.cos(fanAngle) * radius * 0.96;

          const ribDepth = Math.cos(u * Math.PI * 2 * ribCount) * 0.036 * Math.sin(v * Math.PI * 0.85);
          const dome = Math.sin(v * Math.PI * 0.9) * 0.16 * (1 - 0.4 * Math.pow(u - 0.5, 2));
          const z = side * (0.015 + dome + ribDepth);

          // Pearlescent rose-peach-cream gradient across ribs & radius
          const ribBright = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * ribCount);
          const r = ML.Math.lerp(0.98, 1.0, v) * (0.94 + 0.06 * ribBright);
          const g = ML.Math.lerp(0.66, 0.88, v * 0.75 + ribBright * 0.25);
          const bl = ML.Math.lerp(0.76, 0.93, v * 0.65 + ribBright * 0.35);

          b.addVertex(x, y, z, 0, 0, side, r, g, bl);
        }
      }

      const row = uSegs + 1;
      for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
          const a = start + iv * row + iu;
          const c = a + row;
          if (side > 0) {
            b.addQuad(a, a + 1, c + 1, c);
          } else {
            b.addQuad(a, c, c + 1, a + 1);
          }
        }
      }
    }

    // Add cute small hinge ears at the base of the scallop shell
    addEllipsoid(b, 0, -0.34, 0, 0.22, 0.075, 0.08, 12, 8, () => [1.0, 0.9, 0.72]);
    b.computeSmoothNormals();
    return b.build();
  }

  function buildConchShell() {
    const b = new GeoBuilder();
    const steps = 42;
    const points = [];
    const radii = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps; // 0 = wide flared lip bottom, 1 = pointed spire tip
      const ang = t * Math.PI * 5.2;
      const spiralR = 0.24 * Math.pow(1 - t * 0.92, 1.25);
      const y = -0.38 + t * 0.98;
      const x = Math.cos(ang) * spiralR;
      const z = Math.sin(ang) * spiralR;
      points.push([x, y, z]);
      const tubeR = 0.26 * Math.pow(1 - t * 0.88, 1.1) + (t < 0.14 ? (0.14 - t) * 0.45 : 0);
      radii.push(tubeR);
    }

    addTube(
      b,
      points,
      radii,
      14,
      (t, u) => {
        const stripe = 0.5 + 0.5 * Math.sin(t * 28.0 + u * 6.283);
        const r = ML.Math.lerp(1.0, 0.98, t);
        const g = ML.Math.lerp(0.76, 0.58, stripe * 0.55) + t * 0.16;
        const bl = ML.Math.lerp(0.64, 0.82, t * 0.8 + stripe * 0.2);
        return [Math.min(1, r), Math.min(1, g), Math.min(1, bl)];
      },
      null,
      true,
      true
    );

    b.computeSmoothNormals();
    return b.build();
  }

  function buildSeaStar() {
    // Plump, puffy 5-pointed starfish standing facing camera
    const b = new GeoBuilder();
    const aSegs = 65;
    const rSegs = 12;

    for (let side = -1; side <= 1; side += 2) {
      const start = b.vertexCount;
      for (let ir = 0; ir <= rSegs; ir++) {
        const rf = ir / rSegs;
        for (let ia = 0; ia <= aSegs; ia++) {
          const u = ia / aSegs;
          const theta = u * Math.PI * 2;
          // 5 crisp rounded arms pointing nicely (top arm pointing up!)
          const starWave = 0.5 + 0.5 * Math.cos(5 * (theta - Math.PI * 0.5));
          const maxR = 0.38 + 0.48 * Math.pow(starWave, 1.6);
          const rad = rf * maxR;

          const x = Math.cos(theta) * rad;
          const y = Math.sin(theta) * rad;
          const puff = Math.sqrt(Math.max(0, 1 - rf * rf * 0.92));
          const spineRidge = 0.72 + 0.28 * starWave;
          const z = side * (0.03 + 0.19 * puff * spineRidge);

          // Warm golden-coral gradient from sunny center to vibrant tips
          const tipMix = ML.Math.smoothstep(0.18, 0.95, rf);
          const r = 1.0;
          const g = ML.Math.lerp(0.84, 0.52, tipMix * 0.75);
          const bl = ML.Math.lerp(0.32, 0.34, tipMix);

          b.addVertex(x, y, z, 0, 0, side, r, g, bl);
        }
      }

      const row = aSegs + 1;
      for (let ir = 0; ir < rSegs; ir++) {
        for (let ia = 0; ia < aSegs; ia++) {
          const a = start + ir * row + ia;
          const c = a + row;
          if (side > 0) {
            b.addQuad(a, a + 1, c + 1, c);
          } else {
            b.addQuad(a, c, c + 1, a + 1);
          }
        }
      }
    }

    b.computeSmoothNormals();
    return b.build();
  }

  function buildPearlClam() {
    const b = new GeoBuilder();
    const uSegs = 22;
    const vSegs = 10;
    const ribCount = 8;

    // Build two open hinged valves (bottom resting flat, top open at ~58 deg)
    const valves = [
      { tilt: 0.08, yOff: -0.18, flip: -1 },
      { tilt: -0.96, yOff: -0.16, flip: 1 }
    ];

    for (let vIdx = 0; vIdx < valves.length; vIdx++) {
      const vCfg = valves[vIdx];
      const cs = Math.cos(vCfg.tilt);
      const sn = Math.sin(vCfg.tilt);
      const start = b.vertexCount;

      for (let iv = 0; iv <= vSegs; iv++) {
        const v = iv / vSegs;
        for (let iu = 0; iu <= uSegs; iu++) {
          const u = iu / uSegs;
          const fan = (u - 0.5) * Math.PI * 0.92;
          const rad = (0.14 + 0.85 * v) * (1 + 0.04 * Math.cos(u * Math.PI * 2 * ribCount));

          const lx = Math.sin(fan) * rad;
          const lz = Math.cos(fan) * rad;
          const ly = vCfg.flip * (Math.sin(v * Math.PI * 0.9) * 0.16 + Math.cos(u * Math.PI * 2 * ribCount) * 0.03 * v);

          // Rotate around X axis at hinge (z = 0)
          const rx = lx;
          const ry = ly * cs - lz * sn + vCfg.yOff;
          const rz = ly * sn + lz * cs - 0.35;

          const col = [
            ML.Math.lerp(0.99, 1.0, v),
            ML.Math.lerp(0.76, 0.88, v),
            ML.Math.lerp(0.92, 0.96, v)
          ];
          b.addVertex(rx, ry, rz, 0, vCfg.flip, 0, col[0], col[1], col[2]);
        }
      }

      const row = uSegs + 1;
      for (let iv = 0; iv < vSegs; iv++) {
        for (let iu = 0; iu < uSegs; iu++) {
          const a = start + iv * row + iu;
          const c = a + row;
          if (vCfg.flip < 0) {
            b.addQuad(a, a + 1, c + 1, c);
          } else {
            b.addQuad(a, c, c + 1, a + 1);
          }
        }
      }
    }

    // Luminous white-gold Pearl floating cleanly in the open clam!
    addEllipsoid(
      b,
      0,
      0.16,
      0.14,
      0.26,
      0.26,
      0.26,
      18,
      14,
      (_u, v) => [1.0, ML.Math.lerp(0.98, 0.95, v), ML.Math.lerp(0.96, 0.88, v)]
    );

    b.computeSmoothNormals();
    return b.build();
  }

  // ==================== MERMAID MESHES ====================

  function buildMermaidMeshes(palette) {
    // 1. Torso, Head, Face, Seashell Top & Pearl Strap
    const body = new GeoBuilder();
    const skin = [0.97, 0.81, 0.70];
    const skinShadow = [0.92, 0.72, 0.62];

    // Sculpted torso spine from waist (z=0, y=0) forward to upper chest/neck (z=-0.76, y=0.19)
    const torsoPts = [
      [0, 0.0, 0.02],
      [0, 0.03, -0.18],
      [0, 0.07, -0.38],
      [0, 0.13, -0.58],
      [0, 0.19, -0.74]
    ];
    const torsoRadii = [
      [0.21, 0.16],
      [0.18, 0.14],
      [0.23, 0.17],
      [0.25, 0.16],
      [0.095, 0.095]
    ];
    addTube(
      body,
      torsoPts,
      torsoRadii,
      16,
      (t) => ML.Math.lerpColor(skinShadow, skin, ML.Math.smoothstep(0, 0.6, t)),
      null,
      true,
      true
    );

    // Sculpted Seashell Top (front cups + pearl shoulder straps visible from behind!)
    for (let side = -1; side <= 1; side += 2) {
      addEllipsoid(
        body,
        side * 0.105,
        0.04,
        -0.46,
        0.11,
        0.095,
        0.075,
        12,
        10,
        (u) => {
          const rib = 0.88 + 0.12 * Math.cos(u * Math.PI * 10);
          return [palette.top[0] * rib, palette.top[1] * rib, palette.top[2] * rib];
        }
      );
    }

    // Delicate Pearl Shoulder/Back Strap so her back looks detailed from camera
    const strapPts = [
      [-0.14, 0.05, -0.44],
      [-0.14, 0.24, -0.55],
      [-0.08, 0.28, -0.42],
      [0.0, 0.25, -0.36],
      [0.08, 0.28, -0.42],
      [0.14, 0.24, -0.55],
      [0.14, 0.05, -0.44]
    ];
    addTube(body, strapPts, [0.025, 0.022, 0.022, 0.032, 0.022, 0.022, 0.025], 8, () => [1.0, 0.96, 0.92], null, true, true);

    // Cute Hip Belt Ring
    const beltPts = [];
    const beltR = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      beltPts.push([Math.cos(a) * 0.215, Math.sin(a) * 0.165, 0.01]);
      beltR.push(0.032);
    }
    addTube(body, beltPts, beltR, 8, () => palette.clip, null, false, false);

    // Head (slightly tilted forward looking into the ocean)
    addEllipsoid(body, 0, 0.25, -0.92, 0.20, 0.21, 0.21, 16, 12, () => skin);
    // Nose, rosy cheeks & joyful eyes on front (-Z side)
    addEllipsoid(body, 0, 0.24, -1.12, 0.03, 0.028, 0.035, 8, 6, () => [0.95, 0.76, 0.65]);
    for (let side = -1; side <= 1; side += 2) {
      addEllipsoid(body, side * 0.075, 0.28, -1.09, 0.028, 0.032, 0.022, 8, 6, () => [0.14, 0.22, 0.30]);
      addEllipsoid(body, side * 0.115, 0.22, -1.06, 0.042, 0.028, 0.022, 8, 6, () => [0.98, 0.56, 0.62]);
    }

    // 2. Flowing Hair Cap + 9 Overlapping Silky Wavy Ribbon Tresses + Starfish Hairclip
    const hair = new GeoBuilder();
    addEllipsoid(
      hair,
      0,
      0.29,
      -0.88,
      0.23,
      0.22,
      0.235,
      16,
      12,
      (_u, v) => ML.Math.lerpColor(palette.hair, palette.hairTip, v * 0.3),
      (_u, v) => [v * 0.08, 0]
    );

    const strandOffsets = [-0.14, -0.105, -0.07, -0.035, 0.0, 0.035, 0.07, 0.105, 0.14];
    for (let s = 0; s < strandOffsets.length; s++) {
      const sx = strandOffsets[s];
      const arcLift = 0.09 * (1 - Math.abs(sx) * 3.0);
      const pts = [];
      const rads = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10;
        const z = -0.86 + t * 1.16;
        const y = 0.33 + arcLift * Math.sin(t * Math.PI * 0.78) - t * 0.11 + Math.sin(t * 4.4 + s * 0.35) * 0.035;
        const x = sx * (1.0 + t * 0.82) + Math.sin(t * 4.0 + s * 0.4) * 0.025;
        pts.push([x, y, z]);
        rads.push([0.088 * (1 - t * 0.62), 0.042 * (1 - t * 0.62)]);
      }
      addTube(
        hair,
        pts,
        rads,
        8,
        (t) => ML.Math.lerpColor(palette.hair, palette.hairTip, t * 0.72),
        (t) => [Math.pow(t, 1.35) * 0.55, 0],
        false,
        true
      );
    }

    // Cute miniature 5-arm starfish hairclip on right crown
    for (let a = 0; a < 5; a++) {
      const ang = (a / 5) * Math.PI * 2;
      addEllipsoid(
        hair,
        0.19 + Math.cos(ang) * 0.042,
        0.37 + Math.sin(ang) * 0.042,
        -0.86,
        0.045,
        0.022,
        0.022,
        8,
        6,
        () => palette.clip
      );
    }

    // 3. Left & Right Graceful Arms (origin at shoulder joint)
    function buildArm(side) {
      const arm = new GeoBuilder();
      const pts = [
        [0, 0, 0],
        [side * 0.16, -0.05, 0.12],
        [side * 0.25, -0.08, 0.34],
        [side * 0.20, -0.06, 0.58],
        [side * 0.14, -0.05, 0.72]
      ];
      const rads = [0.068, 0.056, 0.048, 0.038, 0.026];
      addTube(arm, pts, rads, 10, () => skin, null, true, true);
      return arm.build();
    }

    // 4. Scalloped Hip Ruffle Collar
    const ruffle = new GeoBuilder();
    const rSegs = 28;
    const rRings = 4;
    for (let ir = 0; ir <= rRings; ir++) {
      const t = ir / rRings;
      for (let is = 0; is <= rSegs; is++) {
        const u = is / rSegs;
        const ang = u * Math.PI * 2;
        const scallop = 1.0 + 0.16 * Math.sin(u * Math.PI * 16) * t;
        const rx = (0.215 + t * 0.13) * scallop;
        const ry = (0.165 + t * 0.11) * scallop;
        const x = Math.cos(ang) * rx;
        const y = Math.sin(ang) * ry;
        const z = 0.01 + t * 0.20;
        const col = ML.Math.lerpColor(palette.tailA, palette.fin, t * 0.85);
        ruffle.addVertex(x, y, z, Math.cos(ang), Math.sin(ang), 0.35, col[0], col[1], col[2], t * 0.15, 0);
      }
    }
    for (let ir = 0; ir < rRings; ir++) {
      for (let is = 0; is < rSegs; is++) {
        const a = ir * (rSegs + 1) + is;
        const c = a + (rSegs + 1);
        ruffle.addQuad(a, c, c + 1, a + 1);
      }
    }
    ruffle.computeSmoothNormals();

    // 5. Continuous Sculpted Tail + Wide Forked Crescent Fluke Fin (with UVs for mermaidTail shader)
    const tail = new GeoBuilder(true);
    const tRings = 26;
    const tSegs = 18;
    const tailLen = 1.72;
    const totalLen = 2.66;

    for (let ir = 0; ir <= tRings; ir++) {
      const s = ir / tRings; // 0..1 along scaly tail
      const z = s * tailLen;
      const tUv = z / totalLen;

      // Natural mermaid hip-to-ankle taper
      const hipBulge = Math.exp(-Math.pow((s - 0.13) * 4.2, 2)) * 0.04;
      const rx = ML.Math.lerp(0.21, 0.068, Math.pow(s, 0.88)) + hipBulge;
      const ry = ML.Math.lerp(0.165, 0.062, Math.pow(s, 0.88)) + hipBulge * 0.7;

      for (let is = 0; is <= tSegs; is++) {
        const u = is / tSegs;
        const ang = u * Math.PI * 2;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        const px = cs * rx;
        const py = sn * ry;
        const nrm = ML.Math.vec3.normalize([cs / rx, sn / ry, 0.08]);

        tail.addVertex(px, py, z, nrm[0], nrm[1], nrm[2], 1, 1, 1, 0.0, 0.0, u, tUv);
      }
    }

    const tailRow = tSegs + 1;
    for (let ir = 0; ir < tRings; ir++) {
      for (let is = 0; is < tSegs; is++) {
        const a = ir * tailRow + is;
        const c = a + tailRow;
        tail.addQuad(a, c, c + 1, a + 1);
      }
    }

    // Wide Forked Crescent Fluke Fin (double-sided smooth lenticular volume)
    const fCols = 26; // u = -1..+1 across left to right wing tip
    const fRows = 14; // s = 0..1 from ankle to crescent outer edge
    for (let side = -1; side <= 1; side += 2) {
      const fStart = tail.vertexCount;
      for (let ir = 0; ir <= fRows; ir++) {
        const fs = ir / fRows;
        for (let ic = 0; ic <= fCols; ic++) {
          const uSpan = (ic / fCols) * 2 - 1; // -1..+1
          const absU = Math.abs(uSpan);

          // Width flares smoothly from slender ankle (0.08) to sweeping crescent span (0.94)
          const halfSpan = ML.Math.lerp(0.08, 0.94, Math.pow(fs, 0.78));
          const x = uSpan * halfSpan;

          // Center V-notch at uSpan=0 ends around z=2.16; wing lobes sweep back to z=2.66!
          const wingCurve = Math.sin(Math.pow(absU, 0.82) * Math.PI * 0.78);
          const outerEdgeZ = 2.12 + wingCurve * 0.54;
          const z = ML.Math.lerp(1.66, outerEdgeZ, fs);
          const tUv = z / totalLen;

          // Thin tapered lenticular fin thickness with delicate fluted rays
          const ray = Math.sin(uSpan * 24.0) * 0.008 * fs;
          const thickness = (1 - fs * 0.92) * 0.055 * (1 - absU * 0.45);
          const y = side * thickness + ray;

          const finMask = ML.Math.smoothstep(0.0, 0.16, fs);
          tail.addVertex(x, y, z, 0, side, 0.15, 1, 1, 1, finMask, uSpan, Math.abs(uSpan), tUv);
        }
      }

      const fRow = fCols + 1;
      for (let ir = 0; ir < fRows; ir++) {
        for (let ic = 0; ic < fCols; ic++) {
          const a = fStart + ir * fRow + ic;
          const c = a + fRow;
          if (side > 0) {
            tail.addQuad(a, c, c + 1, a + 1);
          } else {
            tail.addQuad(a, a + 1, c + 1, c);
          }
        }
      }
    }

    return {
      body: body.build(),
      hair: hair.build(),
      armL: buildArm(-1),
      armR: buildArm(1),
      ruffle: ruffle.build(),
      tail: tail.build()
    };
  }

  // ==================== REEF CORALS, ARCHES & MARINE WILDLIFE ====================

  function buildStaghornCoral() {
    const b = new GeoBuilder();
    const branches = [
      [[0, 0, 0], [0, 0.65, 0], [0.05, 1.35, 0.04], [0.12, 1.95, 0.08]],
      [[0, 0.55, 0], [-0.45, 1.05, 0.18], [-0.72, 1.68, 0.28]],
      [[0, 0.68, 0], [0.46, 1.18, -0.16], [0.76, 1.74, -0.25]],
      [[-0.35, 0.92, 0.14], [-0.22, 1.48, -0.32], [-0.30, 1.92, -0.46]],
      [[0.36, 1.0, -0.12], [0.24, 1.52, 0.34], [0.32, 1.96, 0.48]],
      [[0, 0.32, 0], [-0.28, 0.72, -0.35], [-0.46, 1.24, -0.52]]
    ];
    const rads = [
      [0.24, 0.18, 0.13, 0.08],
      [0.16, 0.12, 0.075],
      [0.16, 0.12, 0.075],
      [0.12, 0.09, 0.06],
      [0.12, 0.09, 0.06],
      [0.14, 0.10, 0.065]
    ];

    for (let i = 0; i < branches.length; i++) {
      addTube(
        b,
        branches[i],
        rads[i],
        9,
        (t) => [ML.Math.lerp(0.84, 1.0, t), ML.Math.lerp(0.55, 0.88, t), ML.Math.lerp(0.68, 0.92, t)],
        null,
        true,
        true
      );
    }
    b.computeSmoothNormals();
    return b.build();
  }

  function buildBrainCoral() {
    const b = new GeoBuilder();
    const segU = 26;
    const segV = 14;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI * 0.56;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        const fold = Math.sin(theta * 7 + Math.cos(phi * 10) * 1.8) * 0.065 + Math.cos(phi * 14) * 0.04;
        const r = 1.0 + fold * sp;
        const x = sp * Math.cos(theta) * r;
        const y = cp * r * 0.78;
        const z = sp * Math.sin(theta) * r;

        const groove = 0.82 + 0.18 * (fold / 0.105 + 0.5);
        b.addVertex(x, y, z, x, y, z, groove, groove * 0.88, groove * 0.75);
      }
    }
    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * row + iu;
        const c = a + row;
        b.addQuad(a, c, c + 1, a + 1);
      }
    }
    b.computeSmoothNormals();
    return b.build();
  }

  function buildTableCoral() {
    const b = new GeoBuilder();
    // Sturdy base stem
    addTube(b, [[0, 0, 0], [0, 0.55, 0]], [0.22, 0.16], 10, () => [0.76, 0.70, 0.84], null, true, true);
    // 3 tiered wavy fan discs
    const tiers = [
      { y: 0.55, rx: 1.05, rz: 0.88, ox: 0.15, oz: 0.05 },
      { y: 0.92, rx: 0.85, rz: 0.72, ox: -0.22, oz: -0.14 },
      { y: 1.24, rx: 0.58, rz: 0.52, ox: 0.10, oz: 0.18 }
    ];
    for (let k = 0; k < tiers.length; k++) {
      const tr = tiers[k];
      addEllipsoid(
        b,
        tr.ox,
        tr.y,
        tr.oz,
        tr.rx,
        0.09,
        tr.rz,
        18,
        8,
        (_u, v) => [ML.Math.lerp(0.84, 1.0, v), ML.Math.lerp(0.68, 0.92, v), ML.Math.lerp(0.84, 0.98, v)]
      );
    }
    b.computeSmoothNormals();
    return b.build();
  }

  function buildKelpFrond() {
    const b = new GeoBuilder();
    const blades = [
      { ox: 0.0, oz: 0.0, h: 6.8, w: 0.36, twist: 0.0 },
      { ox: -0.34, oz: 0.22, h: 5.5, w: 0.30, twist: 1.8 },
      { ox: 0.32, oz: -0.18, h: 6.1, w: 0.32, twist: 3.4 }
    ];

    for (let i = 0; i < blades.length; i++) {
      const bl = blades[i];
      const rows = 20;
      const start = b.vertexCount;
      for (let ir = 0; ir <= rows; ir++) {
        const t = ir / rows;
        const y = t * bl.h;
        const cx = bl.ox + Math.sin(t * 4.5 + bl.twist) * 0.26 * t;
        const cz = bl.oz + Math.cos(t * 3.8 + bl.twist) * 0.18 * t;
        const halfW = bl.w * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92) * (1 - t * 0.28);

        const col = [
          ML.Math.lerp(0.14, 0.42, t),
          ML.Math.lerp(0.68, 0.95, t),
          ML.Math.lerp(0.46, 0.56, t)
        ];
        const sway = Math.pow(t, 1.35) * 0.85;

        const ruffleL = Math.sin(t * 16 + bl.twist) * 0.08 * t;
        const ruffleR = -ruffleL;
        b.addVertex(cx - halfW, y, cz + ruffleL, 0, 0.2, 1, col[0], col[1], col[2], sway, 0);
        b.addVertex(cx + halfW, y, cz + ruffleR, 0, 0.2, 1, col[0] * 1.08, col[1] * 1.05, col[2] * 1.05, sway, 0);
      }

      for (let ir = 0; ir < rows; ir++) {
        const a = start + ir * 2;
        b.addQuad(a, a + 1, a + 3, a + 2);
      }
    }
    b.computeSmoothNormals();
    return b.build();
  }

  function buildAnemone() {
    const b = new GeoBuilder();
    addEllipsoid(b, 0, 0.18, 0, 0.52, 0.28, 0.52, 14, 8, () => [0.95, 0.52, 0.72]);
    const arms = 14;
    for (let i = 0; i < arms; i++) {
      const ang = (i / arms) * Math.PI * 2;
      const ring = i % 2 === 0 ? 0.22 : 0.36;
      const pts = [];
      const rads = [];
      for (let k = 0; k <= 5; k++) {
        const t = k / 5;
        const spread = ring + t * 0.42;
        pts.push([
          Math.cos(ang) * spread,
          0.26 + Math.sin(t * Math.PI * 0.65) * 0.88,
          Math.sin(ang) * spread
        ]);
        rads.push(0.075 * (1 - t * 0.6));
      }
      addTube(
        b,
        pts,
        rads,
        6,
        (t) => [ML.Math.lerp(0.95, 1.0, t), ML.Math.lerp(0.55, 0.92, t), ML.Math.lerp(0.75, 0.98, t)],
        (t) => [t * 0.45, 0],
        false,
        true
      );
    }
    b.computeSmoothNormals();
    return b.build();
  }

  function buildRockArch() {
    const b = new GeoBuilder();
    const steps = 28;
    const pts = [];
    const rads = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const ang = t * Math.PI;
      const x = Math.cos(ang) * 7.2;
      const y = -0.8 + Math.sin(ang) * 8.4;
      const z = Math.sin(t * Math.PI * 3) * 0.45;
      pts.push([x, y, z]);
      const bump = 1.0 + 0.16 * Math.sin(t * 21.0) + 0.1 * Math.cos(t * 13.0);
      rads.push([1.45 * bump, 1.75 * bump]);
    }

    addTube(
      b,
      pts,
      rads,
      14,
      (t, u) => {
        const tex = 0.5 + 0.5 * Math.sin(t * 18 + u * 12);
        const topSun = Math.sin(t * Math.PI);
        return [
          ML.Math.lerp(0.84, 0.96, topSun * 0.7 + tex * 0.3),
          ML.Math.lerp(0.74, 0.86, topSun * 0.8 + tex * 0.2),
          ML.Math.lerp(0.78, 0.88, tex * 0.6)
        ];
      },
      null,
      true,
      true
    );

    // Embedded coral clusters adorning the arch rim
    const decorAngles = [0.22, 0.45, 0.8, 1.25, 1.9, 2.35, 2.75];
    const decorColors = [
      [1.0, 0.46, 0.56],
      [1.0, 0.76, 0.30],
      [0.30, 0.92, 0.82],
      [0.98, 0.54, 0.86],
      [1.0, 0.60, 0.36],
      [0.42, 0.88, 1.0],
      [1.0, 0.84, 0.36]
    ];
    for (let d = 0; d < decorAngles.length; d++) {
      const ang = decorAngles[d];
      const cx = Math.cos(ang) * 8.45;
      const cy = -0.8 + Math.sin(ang) * 9.65;
      const cz = Math.sin(d * 2.1) * 0.55;
      const c = decorColors[d];
      addEllipsoid(b, cx, cy, cz, 0.84, 0.64, 0.74, 10, 8, () => c);
    }

    b.computeSmoothNormals();
    return b.build();
  }

  function buildTropicalFish() {
    const b = new GeoBuilder();
    // Sleek colorful diamond reef fish facing -Z, tail at +Z
    addEllipsoid(
      b,
      0,
      0,
      0,
      0.16,
      0.26,
      0.38,
      14,
      10,
      (u, _v, _x, _y, z) => {
        const stripe = Math.sin(z * 16.0);
        if (stripe > 0.25) return [1.0, 0.98, 0.92];
        if (u > 0.2) return [1.0, 0.62, 0.24];
        return [1.0, 0.55, 0.2];
      },
      (_u, _v, _x, _y, z) => [Math.max(0, (z + 0.15) * 0.4), 0]
    );

    // Cute eyes
    for (let s = -1; s <= 1; s += 2) {
      addEllipsoid(b, s * 0.095, 0.06, -0.24, 0.032, 0.032, 0.032, 6, 6, () => [0.1, 0.15, 0.22]);
    }

    // Top dorsal & bottom ventral fins
    addEllipsoid(b, 0, 0.25, 0.06, 0.025, 0.14, 0.18, 8, 6, () => [1.0, 0.85, 0.32], () => [0.22, 0]);
    addEllipsoid(b, 0, -0.22, 0.06, 0.022, 0.10, 0.14, 8, 6, () => [1.0, 0.85, 0.32], () => [0.22, 0]);

    // Forked tail fin at +Z with lively wag weight
    const tailStart = b.vertexCount;
    b.addVertex(0, 0, 0.34, 1, 0, 0, 1.0, 0.88, 0.35, 0.35, 0);
    b.addVertex(0, 0.22, 0.62, 1, 0, 0, 1.0, 0.94, 0.52, 0.78, 0);
    b.addVertex(0, 0.02, 0.50, 1, 0, 0, 1.0, 0.9, 0.42, 0.62, 0);
    b.addVertex(0, -0.22, 0.62, 1, 0, 0, 1.0, 0.94, 0.52, 0.78, 0);
    b.addTri(tailStart, tailStart + 1, tailStart + 2);
    b.addTri(tailStart, tailStart + 2, tailStart + 3);

    return b.build();
  }

  function buildSeaTurtle() {
    const b = new GeoBuilder();
    // Patterned oval carapace shell (center at 0, facing -Z)
    addEllipsoid(
      b,
      0,
      0.06,
      0,
      0.66,
      0.32,
      0.86,
      18,
      12,
      (u, v) => {
        const scute = Math.sin(u * Math.PI * 10) * Math.sin(v * Math.PI * 8);
        return scute > 0.15 ? [0.22, 0.72, 0.56] : [0.76, 0.68, 0.34];
      }
    );
    // Underside belly shell
    addEllipsoid(b, 0, -0.06, 0, 0.56, 0.14, 0.74, 14, 8, () => [0.92, 0.88, 0.66]);

    // Cute head & eyes (-Z)
    addEllipsoid(b, 0, 0.08, -0.96, 0.20, 0.17, 0.25, 12, 8, () => [0.32, 0.78, 0.58]);
    for (let s = -1; s <= 1; s += 2) {
      addEllipsoid(b, s * 0.13, 0.14, -1.08, 0.036, 0.036, 0.036, 6, 6, () => [0.1, 0.14, 0.2]);
    }

    // Graceful front wing-flippers (mode 1.0 for peaceful vertical flapping!)
    for (let side = -1; side <= 1; side += 2) {
      const fPts = [
        [side * 0.52, 0.0, -0.32],
        [side * 0.95, 0.02, -0.18],
        [side * 1.38, 0.04, 0.12]
      ];
      addTube(
        b,
        fPts,
        [[0.16, 0.06], [0.22, 0.05], [0.09, 0.025]],
        8,
        () => [0.28, 0.76, 0.56],
        (t) => [t * 0.9, 1.0],
        true,
        true
      );
      // Small rear flippers
      const rPts = [
        [side * 0.32, -0.02, 0.68],
        [side * 0.55, -0.04, 0.98]
      ];
      addTube(b, rPts, [[0.11, 0.04], [0.07, 0.025]], 6, () => [0.28, 0.76, 0.56], (t) => [t * 0.3, 1.0], true, true);
    }

    b.computeSmoothNormals();
    return b.build();
  }

  function buildJellyfish() {
    const b = new GeoBuilder();
    // Translucent bell dome (mode 2.0 pulsing)
    const segU = 24;
    const segV = 12;
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const phi = v * Math.PI * 0.58;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        const frill = 1.0 + 0.08 * Math.sin(theta * 8) * Math.pow(v, 2);
        const x = sp * Math.cos(theta) * 0.68 * frill;
        const y = cp * 0.58;
        const z = sp * Math.sin(theta) * 0.68 * frill;
        const col = [ML.Math.lerp(1.0, 0.94, v), ML.Math.lerp(0.84, 0.62, v), ML.Math.lerp(0.98, 1.0, v)];
        b.addVertex(x, y, z, x, y, z, col[0], col[1], col[2], 0.55 + v * 0.45, 2.0);
      }
    }
    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * row + iu;
        const c = a + row;
        b.addQuad(a, c, c + 1, a + 1);
      }
    }

    // 7 flowing ribbon tentacles (mode 0.0 gentle sway)
    for (let tIdx = 0; tIdx < 7; tIdx++) {
      const ang = (tIdx / 7) * Math.PI * 2;
      const ringR = tIdx === 0 ? 0 : 0.28;
      const pts = [];
      const rads = [];
      for (let k = 0; k <= 8; k++) {
        const kt = k / 8;
        pts.push([
          Math.cos(ang) * ringR + Math.sin(kt * 5 + tIdx) * 0.08,
          0.12 - kt * 1.45,
          Math.sin(ang) * ringR + Math.cos(kt * 4.5 + tIdx) * 0.08
        ]);
        rads.push(0.036 * (1 - kt * 0.72));
      }
      addTube(
        b,
        pts,
        rads,
        5,
        (t) => [ML.Math.lerp(1.0, 0.76, t), ML.Math.lerp(0.75, 0.88, t), 1.0],
        (t) => [t * 0.55, 0.0],
        false,
        true
      );
    }

    b.computeSmoothNormals();
    return b.build();
  }

  function buildMantaRay() {
    const b = new GeoBuilder();
    // Graceful broad diamond-crescent wings (mode 1.0 slow flap!)
    const cols = 24;
    const rows = 14;
    for (let side = -1; side <= 1; side += 2) {
      const start = b.vertexCount;
      for (let ir = 0; ir <= rows; ir++) {
        const v = ir / rows; // 0 = nose (-Z), 1 = rear trailing edge (+Z)
        for (let ic = 0; ic <= cols; ic++) {
          const u = (ic / cols) * 2 - 1; // -1..+1 wing span
          const absU = Math.abs(u);
          const span = Math.sin(Math.pow(v, 0.75) * Math.PI * 0.88) * 1.75 + 0.14;
          const x = u * span;
          const z = ML.Math.lerp(-0.95, 0.95, v) + absU * 0.35;
          const thickness = Math.max(0.015, (1 - absU * 0.88) * Math.sin(v * Math.PI) * 0.14);
          const y = side * thickness;

          const col = side > 0
            ? [ML.Math.lerp(0.24, 0.48, absU), ML.Math.lerp(0.62, 0.88, absU), ML.Math.lerp(0.92, 0.98, absU)]
            : [0.94, 0.98, 1.0];
          const flapWeight = ML.Math.smoothstep(0.25, 1.65, Math.abs(x));
          b.addVertex(x, y, z, 0, side, 0, col[0], col[1], col[2], flapWeight, 1.0);
        }
      }
      const row = cols + 1;
      for (let ir = 0; ir < rows; ir++) {
        for (let ic = 0; ic < cols; ic++) {
          const a = start + ir * row + ic;
          const c = a + row;
          if (side > 0) {
            b.addQuad(a, c, c + 1, a + 1);
          } else {
            b.addQuad(a, a + 1, c + 1, c);
          }
        }
      }
    }

    // Slender whip tail
    addTube(b, [[0, 0, 0.85], [0, -0.02, 1.55], [0, 0.02, 2.25]], [0.045, 0.025, 0.01], 6, () => [0.35, 0.72, 0.92], null, true, true);
    b.computeSmoothNormals();
    return b.build();
  }

  // ==================== ENVIRONMENT GRIDS ====================

  function buildSeafloorGrid(cols = 52, rows = 60) {
    const vCount = (cols + 1) * (rows + 1);
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    const colors = new Float32Array(vCount * 3);
    const extra = new Float32Array(vCount * 2);
    const indices = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const d = a + (cols + 1);
        indices.push(a, d, d + 1, a, d + 1, a + 1);
      }
    }

    return {
      cols,
      rows,
      positions,
      normals,
      colors,
      extra,
      indices: new Uint16Array(indices)
    };
  }

  function buildWaterSurfaceGrid(cols = 28, rows = 28, size = 210) {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        positions.push((u - 0.5) * size, 0, (v - 0.5) * size);
        uvs.push(u, v);
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c;
        const d = a + (cols + 1);
        indices.push(a, d, d + 1, a, d + 1, a + 1);
      }
    }

    return {
      positions: new Float32Array(positions),
      uvs: new Float32Array(uvs),
      indices: new Uint16Array(indices)
    };
  }

  function buildSunbeamMesh() {
    // Crossed planes so sunbeams look volumetric from any steering angle
    const positions = new Float32Array([
      -3.4, 0.0, 0.0,
       3.4, 0.0, 0.0,
       5.2, 24.0, 0.0,
      -5.2, 24.0, 0.0,

       0.0, 0.0, -3.4,
       0.0, 0.0, 3.4,
       0.0, 24.0, 5.2,
       0.0, 24.0, -5.2
    ]);
    const uvs = new Float32Array([
      0, 0,
      1, 0,
      1, 1,
      0, 1,

      0, 0,
      1, 0,
      1, 1,
      0, 1
    ]);
    const indices = new Uint16Array([
      0, 1, 2, 0, 2, 3,
      4, 5, 6, 4, 6, 7
    ]);
    return { positions, uvs, indices };
  }

  ML.Geometry = {
    buildScallopShell,
    buildConchShell,
    buildSeaStar,
    buildPearlClam,
    buildMermaidMeshes,
    buildStaghornCoral,
    buildBrainCoral,
    buildTableCoral,
    buildKelpFrond,
    buildAnemone,
    buildRockArch,
    buildTropicalFish,
    buildSeaTurtle,
    buildJellyfish,
    buildMantaRay,
    buildSeafloorGrid,
    buildWaterSurfaceGrid,
    buildSunbeamMesh
  };
})(window);
