/**
 * 3D Coins & Fuel Jerrycan Spawner, Magnet Pull, and Collection Effects
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  class CollectiblesManager {
    constructor(scene, terrain) {
      this.scene = scene;
      this.terrain = terrain;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.items = [];
      this.popping = [];
      this.nextCoinX = 16;
      this.nextFuelX = 90;
      this.fuelSpacing = 92;

      this._initSharedAssets();
    }

    _initSharedAssets() {
      this.coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.14, 18);
      this.coinGeo.rotateX(Math.PI / 2);

      this.coinMaterials = {
        5: new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xca8a04,
          emissiveIntensity: 0.35,
          metalness: 0.75,
          roughness: 0.25
        }),
        25: new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.4,
          metalness: 0.75,
          roughness: 0.2
        }),
        100: new THREE.MeshStandardMaterial({
          color: 0xc084fc,
          emissive: 0x7e22ce,
          emissiveIntensity: 0.45,
          metalness: 0.8,
          roughness: 0.2
        })
      };

      this.fuelBodyMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0x991b1b,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.2
      });
      this.fuelCapMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
    }

    _createFuelMesh() {
      const g = new THREE.Group();
      const can = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.05, 0.52), this.fuelBodyMat);
      can.castShadow = true;
      g.add(can);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.22), this.fuelBodyMat);
      handle.position.set(-0.15, 0.6, 0);
      g.add(handle);

      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.32, 8), this.fuelCapMat);
      spout.position.set(0.28, 0.64, 0);
      spout.rotation.z = -0.35;
      g.add(spout);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.24, 0.54), this.fuelCapMat);
      stripe.position.y = -0.08;
      g.add(stripe);

      return g;
    }

    update(dt, playerX, playerY, radius, perks, callbacks) {
      // Spawn coins ahead
      while (this.nextCoinX < playerX + 125) {
        this._spawnCoinCluster(this.nextCoinX);
        this.nextCoinX += 26 + (Math.abs(Math.sin(this.nextCoinX)) * 14);
      }

      // Spawn fuel cans ahead at strategic intervals
      while (this.nextFuelX < playerX + 135) {
        this._spawnFuelCan(this.nextFuelX);
        this.fuelSpacing = Math.min(132, 92 + this.nextFuelX * 0.012);
        this.nextFuelX += this.fuelSpacing;
      }

      const magnetRange = perks && perks.coinMagnet ? 5.6 : 0;
      const collectDistSq = (radius + 0.95) * (radius + 0.95);
      const time = performance.now() * 0.003;

      for (let i = this.items.length - 1; i >= 0; i--) {
        const item = this.items[i];

        // Cleanup far behind
        if (item.x < playerX - 45) {
          this.group.remove(item.mesh);
          this.items.splice(i, 1);
          continue;
        }

        // Spin / bob animation
        if (item.type === 'coin') {
          item.mesh.rotation.y += dt * 3.2;
          item.mesh.position.y = item.y + Math.sin(time + item.x * 0.3) * 0.15;
        } else {
          item.mesh.rotation.y = Math.sin(time * 0.8 + item.x) * 0.35;
          item.mesh.position.y = item.y + Math.sin(time * 1.4) * 0.18;
        }

        const dx = playerX - item.x;
        const dy = playerY - item.y;
        const dSq = dx * dx + dy * dy;

        // Coin magnet attraction
        if (item.type === 'coin' && magnetRange > 0 && dSq < magnetRange * magnetRange) {
          const pull = Math.min(1, dt * 10);
          item.x += dx * pull;
          item.y += dy * pull;
          item.mesh.position.x = item.x;
          item.mesh.position.y = item.y;
        }

        if (dSq <= collectDistSq) {
          this.items.splice(i, 1);
          this.popping.push({ mesh: item.mesh, life: 0.32, maxLife: 0.32 });

          if (item.type === 'coin' && callbacks.onCoin) {
            callbacks.onCoin(item.value, item.x, item.y);
          } else if (item.type === 'fuel' && callbacks.onFuel) {
            callbacks.onFuel(item.x, item.y);
          }
        }
      }

      // Animate popping items
      for (let i = this.popping.length - 1; i >= 0; i--) {
        const p = this.popping[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.group.remove(p.mesh);
          this.popping.splice(i, 1);
        } else {
          const t = 1 - p.life / p.maxLife;
          p.mesh.position.y += dt * 6.5;
          p.mesh.rotation.y += dt * 14;
          const s = Math.max(0.05, 1 + t * 0.6 - t * t * 1.4);
          p.mesh.scale.setScalar(s);
        }
      }
    }

    _spawnCoinCluster(startX) {
      const count = 4 + Math.floor((Math.sin(startX * 0.7) + 1) * 2);
      const isJumpArc = Math.sin(startX * 0.19) > 0.35;
      const baseAlt = isJumpArc ? 2.4 : 1.05;

      for (let i = 0; i < count; i++) {
        const cx = startX + i * 2.1;
        const groundY = this.terrain.getHeight(cx);
        const arcBoost = isJumpArc ? Math.sin((i / (count - 1 || 1)) * Math.PI) * 2.2 : 0;
        const cy = groundY + baseAlt + arcBoost;

        let val = 5;
        if (i === count - 1 && startX > 180 && Math.sin(startX * 1.3) > 0.45) val = 25;
        if (i === count - 1 && startX > 500 && Math.cos(startX * 0.9) > 0.75) val = 100;

        const mesh = new THREE.Mesh(this.coinGeo, this.coinMaterials[val]);
        mesh.position.set(cx, cy, 0);
        if (val >= 25) mesh.scale.setScalar(1.22);
        this.group.add(mesh);

        this.items.push({ type: 'coin', value: val, x: cx, y: cy, mesh });
      }
    }

    _spawnFuelCan(fx) {
      const fy = this.terrain.getHeight(fx) + 1.15;
      const mesh = this._createFuelMesh();
      mesh.position.set(fx, fy, 0);
      this.group.add(mesh);
      this.items.push({ type: 'fuel', x: fx, y: fy, mesh });
    }

    getUpcomingFuelPositions(playerX, maxAhead) {
      return this.items
        .filter((it) => it.type === 'fuel' && it.x >= playerX - 8 && it.x <= playerX + maxAhead)
        .map((it) => ({ x: it.x, y: it.y }));
    }
  }

  HCR.Collectibles = CollectiblesManager;
})(window);
