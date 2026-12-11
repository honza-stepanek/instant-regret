(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});

  const PRECISION_HEADER = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif'
  ].join('\n');

  const CAUSTIC_GLSL = `
    float causticLayer(vec2 p, float t) {
      // Exact 2*PI / 120.0 scaling with integer wave numbers guarantees zero seam at mod boundaries
      vec2 uv = mod(p, 120.0) * 0.0523598776;
      float c1 = sin(uv.x * 8.0 + t * 1.25 + sin(uv.y * 6.0 - t * 0.85));
      float c2 = sin(uv.y * 9.0 - t * 1.05 + cos(uv.x * 7.0 + t * 1.15));
      float c3 = sin((uv.x + uv.y) * 6.0 + t * 0.75);
      float val = abs(c1 + c2 + c3 * 0.45);
      return pow(max(0.0, 1.0 - val * 0.56), 3.0);
    }

    float waterCaustics(vec2 worldXZ, float t) {
      float a = causticLayer(worldXZ, t);
      float b = causticLayer(worldXZ * 2.0 + vec2(17.0, 31.0), -t * 0.82);
      return clamp(a * 0.65 + b * 0.46, 0.0, 1.2);
    }
  `;

  // 1. Lit 3D Underwater World Shader (Sand, Reefs, Corals, Wildlife, Shells, Upper Mermaid)
  const WORLD_VS = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute vec2 aExtra;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    uniform float uTime;
    uniform float uSwayAmp;
    uniform float uSwayFreq;
    uniform float uSwayPhase;

    varying vec3 vWorldPos;
    varying vec3 vLocalPos;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying vec2 vExtra;

    void main() {
      vec3 pos = aPosition;
      vec3 norm = aNormal;
      float sway = aExtra.x;
      float mode = aExtra.y;

      if (sway > 0.001 && uSwayAmp > 0.0001) {
        if (mode < 0.5) {
          // Horizontal ocean current sway (kelp, hair, fish tail, anemones)
          float ph = uTime * uSwayFreq + uSwayPhase + pos.y * 1.35 + pos.z * 1.15;
          pos.x += sin(ph) * uSwayAmp * sway;
          pos.z += cos(ph * 0.83) * uSwayAmp * 0.42 * sway;
        } else if (mode < 1.5) {
          // Vertical flipper / manta wing flap
          float ph = uTime * uSwayFreq + uSwayPhase - abs(pos.x) * 1.15;
          pos.y += sin(ph) * uSwayAmp * sway;
        } else {
          // Gentle jellyfish bell pulse
          float pulse = sin(uTime * uSwayFreq + uSwayPhase - pos.y * 1.8);
          pos.xz *= 1.0 + pulse * 0.14 * sway;
          pos.y += pulse * 0.09 * sway;
        }
      }

      vec4 worldPos = uModel * vec4(pos, 1.0);
      vWorldPos = worldPos.xyz;
      vLocalPos = aPosition;
      vNormal = normalize((uModel * vec4(norm, 0.0)).xyz);
      vColor = aColor;
      vExtra = aExtra;

      gl_Position = uProj * uView * worldPos;
    }
  `;

  const WORLD_FS = PRECISION_HEADER + '\n' + CAUSTIC_GLSL + `
    uniform float uTime;
    uniform vec3 uCameraPos;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform vec3 uTint;
    uniform vec3 uEmissive;
    uniform float uSpecStrength;
    uniform float uCausticsStrength;
    uniform vec3 uRimColor;
    uniform float uRimStrength;
    uniform float uStarDots;
    uniform float uAlpha;

    varying vec3 vWorldPos;
    varying vec3 vLocalPos;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying vec2 vExtra;

    void main() {
      vec3 N = normalize(vNormal);
      if (!gl_FrontFacing) N = -N;

      vec3 V = normalize(uCameraPos - vWorldPos);
      vec3 L = normalize(vec3(0.32, 0.92, 0.22));
      vec3 H = normalize(L + V);

      vec3 baseColor = vColor * uTint;

      // Optional starfish cream dots & arm ridge highlights
      if (uStarDots > 0.5) {
        float r = length(vLocalPos.xz);
        if (r > 0.01) {
          float ang = atan(vLocalPos.z, vLocalPos.x);
          float armWave = cos(ang * 5.0);
          float armRidge = smoothstep(0.75, 0.98, armWave) * smoothstep(0.12, 0.88, r);
          float dotFreq = sin(r * 22.0) * armRidge;
          float centerRing = smoothstep(0.14, 0.19, r) * (1.0 - smoothstep(0.24, 0.29, r));
          float dotMask = clamp(smoothstep(0.58, 0.85, dotFreq) + centerRing * 0.5, 0.0, 1.0);
          baseColor = mix(baseColor, vec3(1.0, 0.97, 0.86), dotMask * 0.65);
        }
      }

      // Warm sunlit underwater hemisphere lighting so coral pinks/oranges/golds stay vibrant
      float hemi = N.y * 0.5 + 0.5;
      vec3 ambient = mix(vec3(0.42, 0.66, 0.72), vec3(0.94, 0.98, 1.0), hemi) * 0.72;

      float diff = max(dot(N, L), 0.0);
      vec3 sunLight = vec3(1.0, 0.96, 0.86) * diff * 0.68;

      float spec = pow(max(dot(N, H), 0.0), 34.0) * uSpecStrength;
      vec3 specLight = vec3(1.0, 0.98, 0.90) * spec;

      float dist = length(uCameraPos - vWorldPos);
      float causticFade = exp(-dist * 0.014);
      float c = waterCaustics(vWorldPos.xz + vWorldPos.y * 0.25, uTime) * max(N.y * 0.7 + 0.3, 0.0) * uCausticsStrength * causticFade;
      vec3 causticLight = vec3(0.76, 1.0, 0.96) * c;

      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);
      vec3 rimLight = uRimColor * fresnel * uRimStrength;

      vec3 lit = baseColor * (ambient + sunLight + vec3(0.14)) + specLight + causticLight + rimLight + uEmissive;

      // Smooth exponential-squared turquoise water fog
      float fogFactor = 1.0 - exp(-(dist * uFogDensity) * (dist * uFogDensity));
      fogFactor = clamp(fogFactor, 0.0, 1.0);
      vec3 finalColor = mix(lit, uFogColor, fogFactor);

      gl_FragColor = vec4(finalColor, uAlpha);
    }
  `;

  // 2. Iridescent Animated Mermaid Tail & Forked Crescent Fluke Shader
  const TAIL_VS = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute vec2 aExtra;
    attribute vec2 aUv;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    uniform float uTime;
    uniform float uSwimPhase;
    uniform float uTurnBend;
    uniform float uPitchBend;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vFinMask;

    void main() {
      vec3 pos = aPosition;
      vec3 norm = aNormal;

      float t = clamp(aUv.y, 0.0, 1.0);
      float fin = aExtra.x;

      // Smooth dolphin-kick wave traveling from waist (t=0) to fluke tip (t=1)
      float amp = 0.03 + 0.42 * t * t;
      float waveArg = uSwimPhase - t * 4.3;
      float dyWave = sin(waveArg) * amp;

      // Extra delicate ripple across outer crescent fluke blades
      float wingRipple = fin * sin(waveArg - abs(pos.x) * 1.45) * 0.085;

      // Smooth lateral & vertical swimming curvature
      float dxTurn = -uTurnBend * 0.85 * t * t;
      float dyPitch = -uPitchBend * 0.45 * t * t;

      pos.x += dxTurn;
      pos.y += dyWave + dyPitch + wingRipple;

      // Approximate tangent slope for accurate specular ripples along the tail
      float dAmpDt = 0.84 * t;
      float dWaveDt = cos(waveArg) * (-4.3) * amp + sin(waveArg) * dAmpDt;
      float slopeY = (dWaveDt - uPitchBend * 0.9 * t) / 2.55;
      float slopeX = (-uTurnBend * 1.7 * t) / 2.55;

      norm.y -= norm.z * slopeY;
      norm.x -= norm.z * slopeX;
      norm = normalize(norm);

      vec4 worldPos = uModel * vec4(pos, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize((uModel * vec4(norm, 0.0)).xyz);
      vUv = aUv;
      vFinMask = fin;

      gl_Position = uProj * uView * worldPos;
    }
  `;

  const TAIL_FS = PRECISION_HEADER + '\n' + CAUSTIC_GLSL + `
    uniform float uTime;
    uniform vec3 uCameraPos;
    uniform vec3 uFogColor;
    uniform float uFogDensity;
    uniform vec3 uTailColorA;
    uniform vec3 uTailColorB;
    uniform vec3 uFinColor;
    uniform float uShimmerBoost;

    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying vec2 vUv;
    varying float vFinMask;

    void main() {
      vec3 N = normalize(vNormal);
      if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(uCameraPos - vWorldPos);
      vec3 L = normalize(vec3(0.32, 0.92, 0.22));
      vec3 H = normalize(L + V);

      // Seamless overlapping fish-scale pattern along tail body
      float u = vUv.x * 16.0;
      float v = vUv.y * 20.0;
      float row = floor(v);
      float su = fract(u + mod(row, 2.0) * 0.5) - 0.5;
      float sv = fract(v) - 0.42;
      float scaleDist = length(vec2(su * 1.15, sv * 1.45));
      float scaleEdge = smoothstep(0.45, 0.62, scaleDist);
      float scalePearl = smoothstep(0.46, 0.05, scaleDist);

      vec3 bodyGrad = mix(uTailColorA, uTailColorB, smoothstep(0.05, 0.72, vUv.y));
      vec3 scaleTint = bodyGrad * (0.94 + 0.16 * scalePearl) + vec3(0.22, 0.28, 0.32) * scaleEdge * (1.0 - vFinMask);

      // Delicate translucent ribbed rays on the forked crescent fluke without clipping to white
      float ray = 0.5 + 0.5 * sin(vUv.x * 42.0);
      vec3 finBase = mix(uTailColorB, uFinColor, 0.52 + 0.34 * smoothstep(0.65, 1.0, vUv.y));
      vec3 finShade = finBase * (0.86 + 0.16 * ray);
      vec3 baseColor = mix(scaleTint, finShade, vFinMask);

      // Rainbow mother-of-pearl iridescence at grazing angles
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
      vec3 prism = 0.5 + 0.5 * cos(6.2831 * (fresnel * 0.65 + vUv.y * 0.45 + uTime * 0.12) + vec3(0.0, 2.1, 4.2));
      baseColor = mix(baseColor, prism, 0.14 + 0.18 * fresnel + uShimmerBoost * 0.20);

      float hemi = N.y * 0.5 + 0.5;
      vec3 ambient = mix(vec3(0.40, 0.66, 0.72), vec3(0.86, 0.96, 1.0), hemi) * 0.58;
      float diff = max(dot(N, L), 0.0);
      vec3 sunLight = vec3(1.0, 0.96, 0.88) * diff * 0.54;
      float spec = pow(max(dot(N, H), 0.0), 42.0) * (0.48 - 0.24 * vFinMask);

      float c = waterCaustics(vWorldPos.xz, uTime) * max(N.y * 0.65 + 0.35, 0.0) * (0.26 - 0.14 * vFinMask);
      vec3 lit = baseColor * (ambient + sunLight) + vec3(1.0, 0.98, 0.92) * spec + vec3(0.7, 1.0, 0.96) * c;
      lit += prism * (fresnel * 0.14 + uShimmerBoost * 0.16);

      float dist = length(uCameraPos - vWorldPos);
      float fogFactor = clamp(1.0 - exp(-(dist * uFogDensity) * (dist * uFogDensity)), 0.0, 1.0);
      vec3 finalColor = mix(lit, uFogColor, fogFactor);

      float alpha = mix(1.0, 0.86, vFinMask * smoothstep(0.75, 1.0, vUv.y));
      gl_FragColor = vec4(finalColor, alpha);
    }
  `;

  // 3. Shimmering Overhead Water Surface Shader
  const WATER_VS = `
    attribute vec3 aPosition;
    attribute vec2 aUv;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    uniform float uTime;

    varying vec3 vWorldPos;
    varying vec2 vUv;

    void main() {
      vec3 pos = aPosition;
      vec4 worldBase = uModel * vec4(pos, 1.0);
      // Periodic 2*PI / 140.0 * integer keeps surface waves smooth forever
      vec2 wp = mod(worldBase.xz, 140.0) * 0.044879895;
      float wave = sin(wp.x * 6.0 + uTime * 1.5) * 0.24 + cos(wp.y * 5.0 - uTime * 1.25) * 0.22;
      worldBase.y += wave;
      vWorldPos = worldBase.xyz;
      vUv = aUv;
      gl_Position = uProj * uView * worldBase;
    }
  `;

  const WATER_FS = PRECISION_HEADER + '\n' + CAUSTIC_GLSL + `
    uniform float uTime;
    uniform vec3 uCameraPos;
    uniform vec3 uFogColor;
    uniform vec3 uSurfaceTint;

    varying vec3 vWorldPos;
    varying vec2 vUv;

    void main() {
      vec2 p = mod(vWorldPos.xz, 120.0);
      vec2 pAng = p * 0.0523598776;
      float c = waterCaustics(p, uTime * 1.1);
      float ripple = 0.5 + 0.5 * sin(pAng.x * 7.0 + uTime * 1.6) * cos(pAng.y * 6.0 - uTime * 1.3);

      vec3 skyGlow = mix(uSurfaceTint, vec3(0.84, 0.99, 1.0), clamp(c * 0.72 + ripple * 0.24, 0.0, 1.0));

      // Bright shimmering sun window overhead
      vec2 radial = vUv * 2.0 - 1.0;
      float edgeFade = 1.0 - smoothstep(0.35, 0.98, length(radial));
      vec2 sunOffset = radial - vec2(0.08, -0.15);
      float sunDisc = exp(-dot(sunOffset, sunOffset) * 14.0) * (0.7 + 0.3 * c);
      vec3 color = mix(uFogColor, skyGlow + vec3(1.0, 0.98, 0.85) * sunDisc * 0.62, edgeFade);

      gl_FragColor = vec4(color, 0.88);
    }
  `;

  // 4. Volumetric Underwater Sunbeams Shader
  const SUNBEAM_VS = `
    attribute vec3 aPosition;
    attribute vec2 aUv;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;

    varying vec2 vUv;
    varying vec3 vWorldPos;

    void main() {
      vec4 wp = uModel * vec4(aPosition, 1.0);
      vWorldPos = wp.xyz;
      vUv = aUv;
      gl_Position = uProj * uView * wp;
    }
  `;

  const SUNBEAM_FS = PRECISION_HEADER + `
    uniform float uTime;
    uniform vec3 uCameraPos;
    uniform vec3 uBeamColor;
    uniform float uIntensity;

    varying vec2 vUv;
    varying vec3 vWorldPos;

    void main() {
      // Soft radial fade horizontally so edges never show hard lines
      float horiz = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159);
      horiz = pow(horiz, 2.2);

      // Bright near top water surface, gently dissolving toward sandy seabed
      float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.15, vUv.y);

      float shimmer = 0.74 + 0.26 * sin(vUv.x * 10.0 + uTime * 0.95 + vWorldPos.z * 0.08);
      float dist = length(uCameraPos - vWorldPos);
      float distFade = smoothstep(115.0, 20.0, dist) * smoothstep(2.5, 9.0, dist);

      float alpha = horiz * vert * shimmer * distFade * uIntensity;
      gl_FragColor = vec4(uBeamColor, alpha);
    }
  `;

  // 5. Dynamic Billboard Particles (Iridescent Bubbles, 4-Point Sparkles, Halos, Ripple Rings)
  const PARTICLE_VS = `
    attribute vec2 aCorner;
    attribute vec3 aCenter;
    attribute vec4 aColor;
    attribute float aSize;
    attribute float aType;
    attribute float aSpin;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform vec3 uCamRight;
    uniform vec3 uCamUp;

    varying vec2 vLocal;
    varying vec4 vColor;
    varying float vType;

    void main() {
      float cs = cos(aSpin);
      float sn = sin(aSpin);
      vec2 rot = vec2(aCorner.x * cs - aCorner.y * sn, aCorner.x * sn + aCorner.y * cs);
      vec3 worldPos = aCenter + (uCamRight * rot.x + uCamUp * rot.y) * aSize;

      vLocal = aCorner;
      vColor = aColor;
      vType = aType;

      gl_Position = uProj * uView * vec4(worldPos, 1.0);
    }
  `;

  const PARTICLE_FS = PRECISION_HEADER + `
    varying vec2 vLocal;
    varying vec4 vColor;
    varying float vType;

    void main() {
      float r = length(vLocal);
      if (r > 1.0) discard;

      if (vType < 0.5) {
        // Type 0: Iridescent ocean bubble with glossy highlight
        float rim = smoothstep(0.55, 0.92, r) * (1.0 - smoothstep(0.92, 1.0, r));
        float fill = (1.0 - smoothstep(0.0, 0.95, r)) * 0.16;
        float spec = exp(-dot(vLocal - vec2(-0.34, 0.36), vLocal - vec2(-0.34, 0.36)) * 22.0);
        vec3 col = mix(vColor.rgb, vec3(1.0), clamp(spec * 0.95 + rim * 0.35, 0.0, 1.0));
        float alpha = clamp((rim * 0.72 + fill + spec * 0.85) * vColor.a, 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      } else if (vType < 1.5) {
        // Type 1: Crisp 4-point twinkling star sparkle
        float ax = abs(vLocal.x);
        float ay = abs(vLocal.y);
        float spike = exp(-ax * 7.5) * (1.0 - smoothstep(0.0, 1.0, ay))
                    + exp(-ay * 7.5) * (1.0 - smoothstep(0.0, 1.0, ax));
        float core = exp(-r * r * 12.0);
        float alpha = clamp((spike * 0.85 + core * 0.9) * vColor.a, 0.0, 1.0);
        if (alpha < 0.01) discard;
        vec3 col = mix(vColor.rgb, vec3(1.0, 1.0, 0.95), core * 0.7);
        gl_FragColor = vec4(col, alpha);
      } else if (vType < 2.5) {
        // Type 2: Soft collectible aura glow
        float glow = pow(1.0 - r, 2.2);
        float alpha = glow * vColor.a;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb, alpha);
      } else {
        // Type 3: Expanding water ripple ring
        float ring = exp(-pow((r - 0.76) * 7.5, 2.0));
        float alpha = ring * vColor.a;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb, alpha);
      }
    }
  `;

  ML.Shaders = {
    WORLD_VS,
    WORLD_FS,
    TAIL_VS,
    TAIL_FS,
    WATER_VS,
    WATER_FS,
    SUNBEAM_VS,
    SUNBEAM_FS,
    PARTICLE_VS,
    PARTICLE_FS
  };
})(window);
