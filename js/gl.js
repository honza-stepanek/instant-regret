(function (global) {
  'use strict';

  const ML = (global.MermaidLagoon = global.MermaidLagoon || {});

  function compileShader(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader compile failed: ' + info);
    }
    return shader;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link failed: ' + info);
    }

    const attribs = {};
    const numAttribs = gl.getProgramParameter(prog, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < numAttribs; i++) {
      const info = gl.getActiveAttrib(prog, i);
      attribs[info.name] = gl.getAttribLocation(prog, info.name);
    }

    const uniforms = {};
    const numUniforms = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < numUniforms; i++) {
      const info = gl.getActiveUniform(prog, i);
      uniforms[info.name] = gl.getUniformLocation(prog, info.name);
    }

    return { program: prog, attribs, uniforms };
  }

  class GLContext {
    constructor() {
      this.gl = null;
      this.canvas = null;
      this.width = 1;
      this.height = 1;
      this.aspect = 1;
      this.programs = {};
    }

    init(canvas) {
      this.canvas = canvas;
      const opts = {
        alpha: false,
        antialias: true,
        depth: true,
        powerPreference: 'high-performance'
      };
      const gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!gl) return false;
      this.gl = gl;

      const S = ML.Shaders;
      try {
        this.programs.world = createProgram(gl, S.WORLD_VS, S.WORLD_FS);
        this.programs.tail = createProgram(gl, S.TAIL_VS, S.TAIL_FS);
        this.programs.water = createProgram(gl, S.WATER_VS, S.WATER_FS);
        this.programs.sunbeam = createProgram(gl, S.SUNBEAM_VS, S.SUNBEAM_FS);
        this.programs.particle = createProgram(gl, S.PARTICLE_VS, S.PARTICLE_FS);
      } catch (err) {
        console.error(err);
        return false;
      }

      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      // Organic double-sided shells, fins, kelp & hair render seamlessly from all angles
      gl.disable(gl.CULL_FACE);

      this.maxAttribs = Math.min(16, gl.getParameter(gl.MAX_VERTEX_ATTRIBS) || 8);
      this.resize();
      return true;
    }

    disableAllAttribs() {
      const gl = this.gl;
      for (let i = 0; i < this.maxAttribs; i++) {
        gl.disableVertexAttribArray(i);
      }
    }

    resize() {
      if (!this.gl || !this.canvas) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
      const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      this.width = w;
      this.height = h;
      this.aspect = w / h;
      this.gl.viewport(0, 0, w, h);
    }

    createMesh(data, dynamicPositions = false) {
      const gl = this.gl;
      const mesh = {
        indexCount: data.indices.length,
        hasUv: !!data.uvs,
        posBuffer: gl.createBuffer(),
        normBuffer: data.normals ? gl.createBuffer() : null,
        colorBuffer: data.colors ? gl.createBuffer() : null,
        extraBuffer: data.extra ? gl.createBuffer() : null,
        uvBuffer: data.uvs ? gl.createBuffer() : null,
        indexBuffer: gl.createBuffer()
      };

      const usage = dynamicPositions ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, data.positions, usage);

      if (mesh.normBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, data.normals, usage);
      }
      if (mesh.colorBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colorBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, data.colors, usage);
      }
      if (mesh.extraBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.extraBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, data.extra, gl.STATIC_DRAW);
      }
      if (mesh.uvBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, data.uvs, gl.STATIC_DRAW);
      }

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);

      return mesh;
    }

    updateMeshPositions(mesh, positions, normals) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions);
      if (normals && mesh.normBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, normals);
      }
    }

    bindMesh(prog, mesh) {
      const gl = this.gl;
      const a = prog.attribs;
      this.disableAllAttribs();

      if (a.aPosition !== undefined && a.aPosition >= 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuffer);
        gl.enableVertexAttribArray(a.aPosition);
        gl.vertexAttribPointer(a.aPosition, 3, gl.FLOAT, false, 0, 0);
      }
      if (a.aNormal !== undefined && a.aNormal >= 0 && mesh.normBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.normBuffer);
        gl.enableVertexAttribArray(a.aNormal);
        gl.vertexAttribPointer(a.aNormal, 3, gl.FLOAT, false, 0, 0);
      }
      if (a.aColor !== undefined && a.aColor >= 0 && mesh.colorBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.colorBuffer);
        gl.enableVertexAttribArray(a.aColor);
        gl.vertexAttribPointer(a.aColor, 3, gl.FLOAT, false, 0, 0);
      }
      if (a.aExtra !== undefined && a.aExtra >= 0 && mesh.extraBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.extraBuffer);
        gl.enableVertexAttribArray(a.aExtra);
        gl.vertexAttribPointer(a.aExtra, 2, gl.FLOAT, false, 0, 0);
      }
      if (a.aUv !== undefined && a.aUv >= 0 && mesh.uvBuffer) {
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uvBuffer);
        gl.enableVertexAttribArray(a.aUv);
        gl.vertexAttribPointer(a.aUv, 2, gl.FLOAT, false, 0, 0);
      }

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    }

    drawMesh(mesh) {
      this.gl.drawElements(this.gl.TRIANGLES, mesh.indexCount, this.gl.UNSIGNED_SHORT, 0);
    }

    deleteMesh(mesh) {
      if (!mesh || !this.gl) return;
      const gl = this.gl;
      if (mesh.posBuffer) gl.deleteBuffer(mesh.posBuffer);
      if (mesh.normBuffer) gl.deleteBuffer(mesh.normBuffer);
      if (mesh.colorBuffer) gl.deleteBuffer(mesh.colorBuffer);
      if (mesh.extraBuffer) gl.deleteBuffer(mesh.extraBuffer);
      if (mesh.uvBuffer) gl.deleteBuffer(mesh.uvBuffer);
      if (mesh.indexBuffer) gl.deleteBuffer(mesh.indexBuffer);
    }
  }

  class ParticleBatch {
    constructor(glCtx, maxParticles = 700) {
      this.glCtx = glCtx;
      this.maxParticles = maxParticles;
      this.count = 0;

      // 4 vertices per billboard quad * 11 floats per vertex
      // [cornerX, cornerY, centerX, centerY, centerZ, r, g, b, a, size, type, spin] -> 12 floats
      this.strideFloats = 12;
      this.vertices = new Float32Array(maxParticles * 4 * this.strideFloats);

      const indices = new Uint16Array(maxParticles * 6);
      for (let i = 0; i < maxParticles; i++) {
        const v = i * 4;
        const idx = i * 6;
        indices[idx] = v;
        indices[idx + 1] = v + 1;
        indices[idx + 2] = v + 2;
        indices[idx + 3] = v;
        indices[idx + 4] = v + 2;
        indices[idx + 5] = v + 3;
      }

      const gl = glCtx.gl;
      this.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.vertices.byteLength, gl.DYNAMIC_DRAW);

      this.ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }

    clear() {
      this.count = 0;
    }

    push(x, y, z, r, g, b, a, size, type, spin = 0) {
      if (this.count >= this.maxParticles) return;
      const base = this.count * 4 * this.strideFloats;
      const corners = [
        -1, -1,
        1, -1,
        1, 1,
        -1, 1
      ];
      for (let k = 0; k < 4; k++) {
        const o = base + k * this.strideFloats;
        this.vertices[o] = corners[k * 2];
        this.vertices[o + 1] = corners[k * 2 + 1];
        this.vertices[o + 2] = x;
        this.vertices[o + 3] = y;
        this.vertices[o + 4] = z;
        this.vertices[o + 5] = r;
        this.vertices[o + 6] = g;
        this.vertices[o + 7] = b;
        this.vertices[o + 8] = a;
        this.vertices[o + 9] = size;
        this.vertices[o + 10] = type;
        this.vertices[o + 11] = spin;
      }
      this.count++;
    }

    draw(proj, view, camRight, camUp) {
      if (this.count === 0) return;
      const gl = this.glCtx.gl;
      const prog = this.glCtx.programs.particle;
      const u = prog.uniforms;
      const a = prog.attribs;

      gl.useProgram(prog.program);
      this.glCtx.disableAllAttribs();
      gl.uniformMatrix4fv(u.uProj, false, proj);
      gl.uniformMatrix4fv(u.uView, false, view);
      gl.uniform3fv(u.uCamRight, camRight);
      gl.uniform3fv(u.uCamUp, camUp);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.vertices.subarray(0, this.count * 4 * this.strideFloats));

      const strideBytes = this.strideFloats * 4;
      gl.enableVertexAttribArray(a.aCorner);
      gl.vertexAttribPointer(a.aCorner, 2, gl.FLOAT, false, strideBytes, 0);

      gl.enableVertexAttribArray(a.aCenter);
      gl.vertexAttribPointer(a.aCenter, 3, gl.FLOAT, false, strideBytes, 8);

      gl.enableVertexAttribArray(a.aColor);
      gl.vertexAttribPointer(a.aColor, 4, gl.FLOAT, false, strideBytes, 20);

      gl.enableVertexAttribArray(a.aSize);
      gl.vertexAttribPointer(a.aSize, 1, gl.FLOAT, false, strideBytes, 36);

      gl.enableVertexAttribArray(a.aType);
      gl.vertexAttribPointer(a.aType, 1, gl.FLOAT, false, strideBytes, 40);

      gl.enableVertexAttribArray(a.aSpin);
      gl.vertexAttribPointer(a.aSpin, 1, gl.FLOAT, false, strideBytes, 44);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);

      gl.drawElements(gl.TRIANGLES, this.count * 6, gl.UNSIGNED_SHORT, 0);

      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  ML.GL = new GLContext();
  ML.ParticleBatch = ParticleBatch;
})(window);
