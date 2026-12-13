/**
 * Procedural Canvas Textures for 3D Three.js Materials
 * Zero external image dependencies; crisp, repeatable textures.
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});
  const cache = {};

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function createTerrainTexture(topHex, midHex, deepHex, speckleHex, key) {
    if (cache[key]) return cache[key];
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');

    // Deep earth gradient
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, topHex);
    g.addColorStop(0.14, topHex);
    g.addColorStop(0.22, midHex);
    g.addColorStop(1, deepHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle horizontal strata & pebbles
    for (let i = 0; i < 240; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 256;
      const y = 40 + ((Math.sin(i * 78.233) * 19341.123 % 1 + 1) % 1) * 210;
      const r = 2 + (i % 6);
      ctx.fillStyle = i % 2 === 0 ? speckleHex : 'rgba(0,0,0,0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.4, r * 0.85, (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    cache[key] = tex;
    return tex;
  }

  function createTireTexture() {
    if (cache.tire) return cache.tire;
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#2d3440';
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(0, y, 56, 8);
      ctx.fillRect(72, y + 8, 56, 8);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    cache.tire = tex;
    return tex;
  }

  function createCheckerTexture() {
    if (cache.checker) return cache.checker;
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    const size = 16;
    for (let y = 0; y < 128; y += size) {
      for (let x = 0; x < 128; x += size) {
        ctx.fillStyle = ((x / size + y / size) % 2 === 0) ? '#1e293b' : '#334155';
        ctx.fillRect(x, y, size, size);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    cache.checker = tex;
    return tex;
  }

  HCR.Textures = {
    getTerrainTexture: createTerrainTexture,
    getTireTexture: createTireTexture,
    getCheckerTexture: createCheckerTexture
  };
})(window);
