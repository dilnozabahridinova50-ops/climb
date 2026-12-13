/**
 * Procedural Infinite Terrain Generator & 3D Chunked Mesh Builder
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  const CHUNK_LENGTH = 56;
  const STEP_SIZE = 1.0;
  const ROAD_HALF_WIDTH = 4.2;
  const CLIFF_DEPTH = 38;

  class TerrainManager {
    constructor(scene, mapConfig, quality) {
      this.scene = scene;
      this.map = mapConfig;
      this.quality = quality || 'high';
      this.chunks = new Map();
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.seedOffset = this._hashId(mapConfig.id) * 17.3;
      this.texture = HCR.Textures.getTerrainTexture(
        mapConfig.groundTop,
        mapConfig.groundMid,
        mapConfig.groundDeep,
        mapConfig.speckle,
        'terrain_' + mapConfig.id
      );

      this.terrainMat = new THREE.MeshStandardMaterial({
        map: this.texture,
        roughness: mapConfig.id === 'arctic' ? 0.35 : 0.88,
        metalness: mapConfig.id === 'highway' ? 0.18 : 0.05
      });

      this.topStripMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(mapConfig.groundTop),
        roughness: mapConfig.id === 'arctic' ? 0.25 : 0.8,
        metalness: 0.08
      });

      this.caveCeilingMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.95
      });
    }

    _hashId(str) {
      let h = 0;
      for (let i = 0; i < str.length; i++) {
        h = (h * 31 + str.charCodeAt(i)) % 997;
      }
      return h + 1;
    }

    getHeight(x) {
      // Back wall stop & flat starting runway (-16m to +10m)
      if (x <= -14) {
        return 12 + (-14 - x) * 2.2;
      }
      if (x < 0) {
        // Gentle bowl at start behind car
        return Math.max(0, (-x * -x) * 0.03);
      }

      const t = this.map.terrain;
      const s = this.seedOffset;

      // Smooth ramp-in over first 28 meters so start is clean
      const rampIn = Math.min(1, x / 28);
      // Difficulty multiplier scales smoothly with distance
      const diffScale = 1 + Math.min(0.95, x / 1650);

      const wave1 = Math.sin(x * t.hillFreq + s) * t.hillAmp;
      const wave2 = Math.sin(x * t.hillFreq * 0.47 + s * 1.7) * (t.hillAmp * 0.72);
      const climbTrend = Math.sin(x * 0.0085 + s * 0.4) * (4.5 * t.steepScale);

      // Periodic launch ramps & jump valleys
      const jumpPhase = Math.sin(x * t.jumpFreq + s * 2.1);
      const jumpRamp = jumpPhase > 0.62 ? Math.pow((jumpPhase - 0.62) / 0.38, 1.5) * 3.8 * diffScale : 0;

      // Surface micro-roughness for suspension workout
      const rough =
        (Math.sin(x * t.roughFreq + s) * 0.6 + Math.cos(x * t.roughFreq * 2.15) * 0.4) *
        t.roughAmp *
        Math.min(1.4, 0.6 + x / 900);

      // Gentle overall elevation drift
      const drift = Math.sin(x * 0.0032) * 8.0;

      return (wave1 + wave2 + climbTrend + jumpRamp + rough) * rampIn * diffScale + drift * rampIn;
    }

    getNormal(x) {
      const dx = 0.25;
      const hL = this.getHeight(x - dx);
      const hR = this.getHeight(x + dx);
      const slopeX = 2 * dx;
      const slopeY = hR - hL;
      const len = Math.hypot(slopeX, slopeY) || 1;
      // Normal points up-left relative to slope tangent (slopeX, slopeY)
      return {
        nx: -slopeY / len,
        ny: slopeX / len,
        tx: slopeX / len,
        ty: slopeY / len,
        angle: Math.atan2(slopeY, slopeX)
      };
    }

    update(playerX) {
      const minChunk = Math.floor((playerX - 75) / CHUNK_LENGTH);
      const maxChunk = Math.floor((playerX + 150) / CHUNK_LENGTH);

      // Remove old chunks behind camera
      for (const [idx, chunkObj] of this.chunks.entries()) {
        if (idx < minChunk) {
          this.group.remove(chunkObj);
          chunkObj.traverse((child) => {
            if (child.geometry) child.geometry.dispose();
          });
          this.chunks.delete(idx);
        }
      }

      // Generate missing chunks ahead
      for (let idx = minChunk; idx <= maxChunk; idx++) {
        if (!this.chunks.has(idx)) {
          const chunk = this._buildChunk(idx);
          this.chunks.set(idx, chunk);
          this.group.add(chunk);
        }
      }
    }

    _buildChunk(chunkIdx) {
      const chunkGroup = new THREE.Group();
      const startX = chunkIdx * CHUNK_LENGTH;
      const steps = Math.round(CHUNK_LENGTH / STEP_SIZE);

      // 1. Front cliff wall + Top road surface + Back skirt (unified indexed BufferGeometry)
      const positions = [];
      const uvs = [];
      const indices = [];

      for (let i = 0; i <= steps; i++) {
        const x = startX + i * STEP_SIZE;
        const y = this.getHeight(x);
        const u = i / steps;

        // 4 vertices per X slice:
        // 0: back-top (z = -ROAD_HALF_WIDTH)
        // 1: front-top (z = +ROAD_HALF_WIDTH)
        // 2: front-bottom (z = +ROAD_HALF_WIDTH, y - CLIFF_DEPTH)
        positions.push(
          x, y, -ROAD_HALF_WIDTH,
          x, y, ROAD_HALF_WIDTH,
          x, y - CLIFF_DEPTH, ROAD_HALF_WIDTH
        );
        uvs.push(
          u * 3, 0,
          u * 3, 0.14,
          u * 3, 1
        );
      }

      for (let i = 0; i < steps; i++) {
        const b = i * 3;
        const n = (i + 1) * 3;
        // Top surface (0, 1, n+1, n)
        indices.push(b + 0, b + 1, n + 1);
        indices.push(b + 0, n + 1, n + 0);
        // Front cliff face (1, 2, n+2, n+1)
        indices.push(b + 1, b + 2, n + 2);
        indices.push(b + 1, n + 2, n + 1);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();

      const terrainMesh = new THREE.Mesh(geo, this.terrainMat);
      terrainMesh.receiveShadow = this.quality !== 'low';
      chunkGroup.add(terrainMesh);

      // 2. Road tire-track / surface lane highlight
      const stripPos = [];
      const stripIdx = [];
      for (let i = 0; i <= steps; i++) {
        const x = startX + i * STEP_SIZE;
        const y = this.getHeight(x) + 0.03;
        stripPos.push(x, y, -1.65, x, y, 1.65);
      }
      for (let i = 0; i < steps; i++) {
        const b = i * 2;
        const n = (i + 1) * 2;
        stripIdx.push(b, b + 1, n + 1, b, n + 1, n);
      }
      const stripGeo = new THREE.BufferGeometry();
      stripGeo.setAttribute('position', new THREE.Float32BufferAttribute(stripPos, 3));
      stripGeo.setIndex(stripIdx);
      stripGeo.computeVertexNormals();
      const stripMesh = new THREE.Mesh(stripGeo, this.topStripMat);
      stripMesh.receiveShadow = this.quality !== 'low';
      chunkGroup.add(stripMesh);

      // 3. Cave ceiling if applicable
      if (this.map.hasCeiling) {
        const ceilPos = [];
        const ceilIdx = [];
        for (let i = 0; i <= steps; i++) {
          const x = startX + i * STEP_SIZE;
          const cy = this.getHeight(x) + 17 + Math.sin(x * 0.12) * 2.6;
          ceilPos.push(x, cy, -5, x, cy, 5, x, cy + 16, 5);
        }
        for (let i = 0; i < steps; i++) {
          const b = i * 3;
          const n = (i + 1) * 3;
          ceilIdx.push(b + 1, b + 0, n + 0, b + 1, n + 0, n + 1);
          ceilIdx.push(b + 2, b + 1, n + 1, b + 2, n + 1, n + 2);
        }
        const ceilGeo = new THREE.BufferGeometry();
        ceilGeo.setAttribute('position', new THREE.Float32BufferAttribute(ceilPos, 3));
        ceilGeo.setIndex(ceilIdx);
        ceilGeo.computeVertexNormals();
        chunkGroup.add(new THREE.Mesh(ceilGeo, this.caveCeilingMat));
      }

      // 4. Scenery props along background edge
      const propStep = this.quality === 'low' ? 14 : 9;
      for (let px = startX + 3; px < startX + CHUNK_LENGTH; px += propStep) {
        const hash = Math.abs(Math.sin(px * 12.9898 + this.seedOffset) * 43758.5453) % 1;
        if (hash < 0.72) {
          const py = this.getHeight(px);
          const pz = -ROAD_HALF_WIDTH - 1.2 - hash * 7.5;
          const prop = this._createProp(this.map.propType, hash, py);
          if (prop) {
            prop.position.set(px, py, pz);
            chunkGroup.add(prop);
          }
        }
      }

      // Distance milestone markers every 100m
      for (let mx = Math.ceil(startX / 100) * 100; mx < startX + CHUNK_LENGTH; mx += 100) {
        if (mx > 0) {
          const sign = this._createMilestoneSign(mx);
          sign.position.set(mx, this.getHeight(mx), -2.9);
          chunkGroup.add(sign);
        }
      }

      return chunkGroup;
    }

    _createMilestoneSign(meters) {
      const g = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 2.1, 6),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
      );
      post.position.y = 1.05;
      g.add(post);

      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, 0, 128, 64);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, 122, 58);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meters + 'm', 64, 34);

      const board = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.68, 0.1),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) })
      );
      board.position.y = 2.05;
      g.add(board);
      return g;
    }

    _createProp(type, seed) {
      const g = new THREE.Group();
      const scale = 0.8 + seed * 0.7;

      if (type === 'tree' || type === 'mossTree') {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.34, 2.4 * scale, 6),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
        );
        trunk.position.y = 1.2 * scale;
        g.add(trunk);
        const foliageColor = type === 'mossTree' ? 0x15803d : 0x22c55e;
        const crown = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.35 * scale, 0),
          new THREE.MeshStandardMaterial({ color: foliageColor, roughness: 0.8 })
        );
        crown.position.y = 2.9 * scale;
        g.add(crown);
      } else if (type === 'pine') {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.28, 1.8 * scale, 6),
          new THREE.MeshStandardMaterial({ color: 0x57534e })
        );
        trunk.position.y = 0.9 * scale;
        g.add(trunk);
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(1.25 * scale, 3.4 * scale, 7),
          new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.7 })
        );
        cone.position.y = 2.9 * scale;
        g.add(cone);
      } else if (type === 'cactus') {
        const mat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 2.6 * scale, 7), mat);
        body.position.y = 1.3 * scale;
        g.add(body);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1 * scale, 6), mat);
        arm.position.set(0.45, 1.6 * scale, 0);
        arm.rotation.z = -0.6;
        g.add(arm);
      } else if (type === 'lamp') {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.12, 4.6, 6),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 })
        );
        pole.position.y = 2.3;
        g.add(pole);
        const bulb = new THREE.Mesh(
          new THREE.BoxGeometry(0.7, 0.2, 0.35),
          new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        bulb.position.set(0.3, 4.55, 0);
        g.add(bulb);
      } else if (type === 'crystal') {
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.95 * scale, 0),
          new THREE.MeshStandardMaterial({
            color: 0xa855f7,
            emissive: 0x6b21a8,
            emissiveIntensity: 0.6,
            roughness: 0.25
          })
        );
        crystal.scale.set(0.65, 1.8, 0.65);
        crystal.position.y = 1.1 * scale;
        crystal.rotation.z = (seed - 0.5) * 0.5;
        g.add(crystal);
      } else if (type === 'crater' || type === 'boulder') {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.1 * scale, 0),
          new THREE.MeshStandardMaterial({ color: type === 'crater' ? 0x64748b : 0x94a3b8, roughness: 0.95 })
        );
        rock.scale.y = 0.65;
        rock.position.y = 0.45 * scale;
        g.add(rock);
      }
      return g;
    }
  }

  HCR.Terrain = TerrainManager;
})(window);
