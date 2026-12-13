/**
 * Main Gameplay Loop, Three.js 3D Scene, Particle System, Fuel & Stunt Engine, and 2D Canvas Radar
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  let renderer = null;
  let scene = null;
  let camera = null;
  let camCtrl = null;
  let terrain = null;
  let physics = null;
  let vehicleModel = null;
  let collectibles = null;

  let particles = [];
  let particleGeo = null;
  let starsGroup = null;
  let sunLight = null;
  let animId = null;
  let lastFrameTime = 0;
  let accumulator = 0;

  let state = 'idle'; // 'playing' | 'paused' | 'gameover'
  let runStats = null;
  let emptyFuelCoastTime = 0;

  const FIXED_DT = 1 / 60;

  const input = {
    gas: false,
    brake: false,
    stabilize: false
  };

  function ensureRenderer() {
    if (renderer) return;
    const container = document.getElementById('game-webgl-container');
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    camera = new THREE.PerspectiveCamera(48, Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight), 0.2, 260);
    camCtrl = new HCR.CameraController(camera);
    particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    resize();
  }

  function createSkyTexture(topHex, bottomHex) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, topHex);
    g.addColorStop(1, bottomHex);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 256);
    return new THREE.CanvasTexture(c);
  }

  function buildSceneForRun(mapCfg, vehicleDef, upgrades, quality) {
    scene = new THREE.Scene();
    scene.background = createSkyTexture(mapCfg.skyTop, mapCfg.skyBottom);
    scene.fog = new THREE.FogExp2(mapCfg.fogColor, mapCfg.isSpace ? 0.004 : 0.0085);

    const hemi = new THREE.HemisphereLight(mapCfg.sunColor, mapCfg.ambientColor, mapCfg.hasCeiling ? 0.65 : 0.9);
    scene.add(hemi);

    sunLight = new THREE.DirectionalLight(mapCfg.sunColor, mapCfg.isSpace ? 1.25 : 1.05);
    sunLight.position.set(12, 24, 14);
    sunLight.castShadow = quality !== 'low';
    sunLight.shadow.mapSize.set(quality === 'high' ? 1024 : 512, quality === 'high' ? 1024 : 512);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 70;
    const d = 18;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Stars & Earth backdrop for Moon
    if (mapCfg.isSpace) {
      starsGroup = new THREE.Group();
      const starGeo = new THREE.BufferGeometry();
      const verts = [];
      for (let i = 0; i < 650; i++) {
        verts.push((Math.random() - 0.5) * 260, 10 + Math.random() * 110, -45 - Math.random() * 80);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      starsGroup.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.45 })));

      const earth = new THREE.Mesh(
        new THREE.SphereGeometry(7.5, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x0f172a, roughness: 0.7 })
      );
      earth.position.set(22, 24, -65);
      starsGroup.add(earth);
      scene.add(starsGroup);
    } else {
      starsGroup = null;
    }

    terrain = new HCR.Terrain(scene, mapCfg, quality);
    terrain.update(0);

    vehicleModel = new HCR.VehicleModel(vehicleDef, upgrades);
    scene.add(vehicleModel.root);

    physics = new HCR.Physics(vehicleModel.stats, mapCfg, terrain);
    collectibles = new HCR.Collectibles(scene, terrain);
    particles = [];

    // Wire physics stunt & landing audio/FX hooks
    physics.onJumpEvent = () => {
      HCR.Audio.playJump();
    };
    physics.onLandEvent = (intensity) => {
      HCR.Audio.playLand(intensity);
      if (intensity > 0.35) camCtrl.addShake(intensity * 0.65);
      spawnParticleBurst(physics.x, physics.y - 0.6, mapCfg.dustColor, Math.round(6 + intensity * 10));
    };
    physics.onStuntEvent = (type, baseCoins, count) => {
      const perks = HCR.Storage.get().shopPerks || {};
      const mult = perks.stuntMultiplier ? 2 : 1;
      const bonus = baseCoins * mult;
      runStats.bonusCoins += bonus;
      if (type === 'BACKFLIP' || type === 'FRONTFLIP') {
        runStats.flips += count;
        runStats.stuntTags.add(`${type} x${count}`);
      } else if (type === 'WHEELIE') {
        runStats.wheelies += 1;
        runStats.stuntTags.add('WHEELIE');
      } else if (type === 'AIR TIME') {
        runStats.airSeconds += count;
        runStats.stuntTags.add('BIG AIR');
      }
      HCR.Audio.playStunt();
      pushStuntPopup(`${type}! +${bonus}`);
    };

    camCtrl.reset(physics.x, physics.y);
  }

  function pushStuntPopup(text) {
    const $feed = $('#stunt-feed');
    const $el = $(`<div class="stunt-pill">${text}</div>`);
    $feed.append($el);
    setTimeout(() => $el.remove(), 1480);
  }

  function spawnParticleBurst(x, y, colorHex, count) {
    const q = HCR.Storage.get().settings.quality;
    if (q === 'low' && particles.length > 25) return;
    if (particles.length > 90) return;

    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(particleGeo, mat);
      mesh.position.set(x + (Math.random() - 0.5) * 0.6, y + Math.random() * 0.3, (Math.random() - 0.5) * 0.9);
      scene.add(mesh);
      particles.push({
        mesh,
        vx: (Math.random() - 0.5) * 5.5,
        vy: 1.5 + Math.random() * 4.5,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75
      });
    }
  }

  function updateParticles(dt) {
    // Wheel dust when driving on ground
    if (state === 'playing' && (physics.rearGrounded || physics.frontGrounded) && Math.abs(physics.vx) > 2.5) {
      if (Math.random() < (input.gas || input.brake ? 0.55 : 0.2)) {
        const wheelPos = physics.rearGrounded ? physics.rearWorldPos : physics.frontWorldPos;
        spawnParticleBurst(wheelPos.x - 0.25, wheelPos.y - vehicleModel.stats.wheelRadius * 0.7, runStats.map.dustColor, 1);
      }
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        scene.remove(p.mesh);
        particles.splice(i, 1);
      } else {
        p.vy -= 14 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
      }
    }
  }

  function startRun() {
    ensureRenderer();
    const save = HCR.Storage.get();
    const vehicleId = HCR.Storage.getSelectedVehicle();
    const mapId = HCR.Storage.getSelectedMap();

    const vehicleDef = HCR.Vehicles.getById(vehicleId);
    const upgrades = HCR.Storage.getVehicleUpgrades(vehicleId);
    const mapCfg = HCR.Maps.getById(mapId);

    buildSceneForRun(mapCfg, vehicleDef, upgrades, save.settings.quality);

    runStats = {
      vehicleDef,
      map: mapCfg,
      maxDistance: 0,
      coins: 0,
      bonusCoins: 0,
      flips: 0,
      wheelies: 0,
      airSeconds: 0,
      coinCombo: 0,
      coinComboTimer: 0,
      fuel: vehicleModel.stats.fuelMax,
      maxFuel: vehicleModel.stats.fuelMax,
      wasLowFuel: false,
      lowFuelRecovered: false,
      stuntTags: new Set()
    };

    emptyFuelCoastTime = 0;
    state = 'playing';
    input.gas = false;
    input.brake = false;
    input.stabilize = false;

    $('#pause-overlay, #gameover-overlay').addClass('d-none');
    $('#low-fuel-warning').addClass('d-none');
    $('#hud-fuel-card').removeClass('low-fuel');
    $('#stunt-feed').empty();

    $('#hud-map-name').text(mapCfg.name.toUpperCase());
    $('#hud-vehicle-name').text(vehicleDef.name);
    $('#hud-best').text(HCR.Storage.getBestDistance(mapCfg.id));

    HCR.Audio.unlock();
    HCR.Audio.startEngine(vehicleDef.soundPreset);

    lastFrameTime = performance.now();
    accumulator = 0;
    if (!animId) loop(lastFrameTime);
  }

  function stepSimulation(dt) {
    if (state !== 'playing') return;

    // Fuel consumption
    const throttle = input.gas || input.brake;
    const burnRate = vehicleModel.stats.fuelBurn * runStats.map.fuelDrainMult * (throttle ? 1.15 : 0.42);
    runStats.fuel = Math.max(0, runStats.fuel - burnRate * dt);

    const activeInput = runStats.fuel > 0 ? input : { gas: false, brake: false, stabilize: input.stabilize };

    if (input.brake && (physics.rearGrounded || physics.frontGrounded) && physics.vx > 8) {
      HCR.Audio.playBrakeScreech();
    }

    physics.step(dt, activeInput);

    if (physics.crashed) {
      triggerGameOver(physics.crashReason || 'head_crash');
      return;
    }

    // Out-of-fuel check (allow short coast to stop)
    if (runStats.fuel <= 0) {
      emptyFuelCoastTime += dt;
      if (Math.abs(physics.vx) < 1.1 || emptyFuelCoastTime > 2.4) {
        triggerGameOver('out_of_fuel');
        return;
      }
    }

    // Track max forward distance
    const dist = Math.max(0, Math.floor(physics.x));
    if (dist > runStats.maxDistance) {
      runStats.maxDistance = dist;
    }

    if (runStats.coinComboTimer > 0) {
      runStats.coinComboTimer -= dt;
      if (runStats.coinComboTimer <= 0) runStats.coinCombo = 0;
    }

    // Update world chunks & collectibles
    terrain.update(physics.x);
    collectibles.update(
      dt,
      physics.x,
      physics.y,
      vehicleModel.stats.wheelRadius + 0.55,
      HCR.Storage.get().shopPerks,
      {
        onCoin: (val, cx, cy) => {
          runStats.coins += val;
          runStats.coinCombo += 1;
          runStats.coinComboTimer = 1.2;
          HCR.Audio.playCoin(runStats.coinCombo);
          spawnParticleBurst(cx, cy, 0xfacc15, 6);
        },
        onFuel: (fx, fy) => {
          if (runStats.wasLowFuel) runStats.lowFuelRecovered = true;
          runStats.fuel = runStats.maxFuel;
          emptyFuelCoastTime = 0;
          HCR.Audio.playFuel();
          spawnParticleBurst(fx, fy, 0x22c55e, 10);
          pushStuntPopup('FUEL REFILLED!');
        }
      }
    );

    // Sync engine audio
    const speedNorm = Math.abs(physics.vx) / vehicleModel.stats.maxSpeed;
    const airborne = !physics.rearGrounded && !physics.frontGrounded;
    HCR.Audio.updateEngine(speedNorm, input.gas && runStats.fuel > 0, airborne);
  }

  function triggerGameOver(reason) {
    if (state === 'gameover') return;
    state = 'gameover';
    HCR.Audio.stopEngine();
    HCR.Audio.playGameOver(reason);
    if (reason === 'head_crash') {
      camCtrl.addShake(1.0);
    }

    // Save earnings, stats & records
    const totalEarned = runStats.coins + runStats.bonusCoins;
    HCR.Storage.addCoins(totalEarned);
    const isNewRecord = HCR.Storage.updateBestDistance(runStats.map.id, runStats.maxDistance);

    const save = HCR.Storage.get();
    save.stats.totalRuns += 1;
    save.stats.totalFlips += runStats.flips;
    save.stats.totalWheelies += runStats.wheelies;
    save.stats.totalAirSeconds += runStats.airSeconds;
    if (runStats.lowFuelRecovered) save.stats.lowFuelRecoveries += 1;
    HCR.Storage.save();

    const newlyUnlocked = HCR.UI.evaluateAchievements();

    // Populate Game Over UI
    const isFuel = reason === 'out_of_fuel';
    $('#go-reason-badge').text(isFuel ? 'TANK EMPTY!' : 'DRIVER DOWN!');
    $('#go-subtitle').text(isFuel ? 'You ran out of fuel on the trail.' : 'Driver head impacted the ground.');
    $('#go-new-record').toggleClass('d-none', !isNewRecord);

    $('#go-distance').text(runStats.maxDistance.toLocaleString() + ' m');
    $('#go-coins').text('+' + runStats.coins.toLocaleString());
    $('#go-bonuses').text('+' + runStats.bonusCoins.toLocaleString());
    $('#go-total').text('+' + totalEarned.toLocaleString());

    const $tags = $('#go-stunt-tags').empty();
    runStats.stuntTags.forEach((tag) => {
      $tags.append(`<span class="go-stunt-tag">${tag}</span>`);
    });
    if (newlyUnlocked.length > 0) {
      $tags.append(`<span class="go-stunt-tag border-warning text-warning">${newlyUnlocked.length} Achievement(s) Unlocked!</span>`);
    }

    HCR.UI.refreshCoinBalances();

    setTimeout(() => {
      if (state === 'gameover') {
        $('#gameover-overlay').removeClass('d-none');
      }
    }, 650);
  }

  function updateHUD() {
    if (!runStats || !physics) return;

    $('#hud-distance').text(runStats.maxDistance.toLocaleString());
    $('#hud-coins').text((runStats.coins + runStats.bonusCoins).toLocaleString());

    const kmh = Math.round(Math.hypot(physics.vx, physics.vy) * 3.6);
    $('#hud-speed').text(kmh);

    const fuelPct = Math.max(0, Math.min(100, Math.round((runStats.fuel / runStats.maxFuel) * 100)));
    $('#hud-fuel-pct').text(fuelPct + '%');
    $('#hud-fuel-bar').css('width', fuelPct + '%');

    const isLow = fuelPct <= 22;
    if (isLow) runStats.wasLowFuel = true;
    $('#hud-fuel-card').toggleClass('low-fuel', isLow);
    $('#low-fuel-warning').toggleClass('d-none', !isLow || state !== 'playing');

    draw2DCanvasOverlay(kmh);
  }

  function draw2DCanvasOverlay(kmh) {
    const canvas = document.getElementById('game-2d-canvas');
    if (!canvas || canvas.offsetParent === null) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Left side: Terrain Elevation Radar (HTML5 2D Canvas)
    const radarW = 200;
    const startX = physics.x - 10;
    const spanX = 85;
    const baseCarY = physics.y;

    ctx.save();
    ctx.beginPath();
    ctx.rect(8, 8, radarW, h - 16);
    ctx.clip();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, radarW, h - 16);

    // Draw hill profile
    ctx.beginPath();
    for (let px = 0; px <= radarW; px += 4) {
      const worldX = startX + (px / radarW) * spanX;
      const worldY = terrain.getHeight(worldX);
      const sy = h * 0.62 - (worldY - baseCarY) * 2.2;
      if (px === 0) ctx.moveTo(8 + px, sy);
      else ctx.lineTo(8 + px, sy);
    }
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Upcoming Fuel Cans on radar
    const fuels = collectibles.getUpcomingFuelPositions(physics.x, spanX - 10);
    fuels.forEach((f) => {
      const fx = 8 + ((f.x - startX) / spanX) * radarW;
      const fy = h * 0.62 - (f.y - baseCarY) * 2.2;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(fx, Math.max(14, Math.min(h - 14, fy)), 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Player Marker
    const playerRx = 8 + ((physics.x - startX) / spanX) * radarW;
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(playerRx, h * 0.62, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('TERRAIN RADAR', 14, 20);
    ctx.restore();

    // Right side: Analog Tachometer / Speed Dial
    const cx = 264;
    const cy = 62;
    const r = 36;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.85, Math.PI * 2.15);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 6;
    ctx.stroke();

    const maxKmh = Math.round(vehicleModel.stats.maxSpeed * 3.6);
    const ratio = Math.max(0, Math.min(1, kmh / Math.max(40, maxKmh)));
    const endAng = Math.PI * 0.85 + ratio * (Math.PI * 1.3);
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.85, endAng);
    ctx.strokeStyle = ratio > 0.8 ? '#ef4444' : '#22c55e';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Needle
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(endAng) * (r - 6), cy + Math.sin(endAng) * (r - 6));
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kmh, cx, cy + 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px sans-serif';
    ctx.fillText('KM/H', cx, cy + 27);
  }

  function loop(now) {
    if (state === 'idle') {
      animId = null;
      return;
    }
    animId = requestAnimationFrame(loop);

    const frameDt = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (state === 'playing' || state === 'gameover') {
      accumulator += frameDt;
      while (accumulator >= FIXED_DT) {
        if (state === 'playing') {
          stepSimulation(FIXED_DT);
        } else if (state === 'gameover') {
          physics.step(FIXED_DT, { gas: false, brake: false, stabilize: false });
        }
        accumulator -= FIXED_DT;
      }

      vehicleModel.syncFromPhysics(physics);
      camCtrl.update(frameDt, physics, terrain);
      updateParticles(frameDt);

      // Move sun shadow frustum with vehicle
      if (sunLight) {
        sunLight.position.set(physics.x + 12, physics.y + 24, 14);
        sunLight.target.position.set(physics.x, physics.y, 0);
      }
      if (starsGroup) {
        starsGroup.position.x = physics.x * 0.88;
      }

      if (state === 'playing') updateHUD();
      renderer.render(scene, camera);
    }
  }

  function resize() {
    if (!renderer || !camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  HCR.Game = {
    startRun,
    restart() {
      startRun();
    },
    pause() {
      if (state !== 'playing') return;
      state = 'paused';
      HCR.Audio.stopEngine();
      $('#pause-summary').text(`${runStats.map.name} • ${runStats.vehicleDef.name}`);
      $('#pause-overlay').removeClass('d-none');
    },
    resume() {
      if (state !== 'paused') return;
      state = 'playing';
      lastFrameTime = performance.now();
      $('#pause-overlay').addClass('d-none');
      HCR.Audio.startEngine(runStats.vehicleDef.soundPreset);
    },
    stop() {
      state = 'idle';
      HCR.Audio.stopEngine();
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    },
    getState() {
      return state;
    },
    setInput(key, pressed) {
      input[key] = pressed;
      if (key === 'gas') $('#pedal-gas').toggleClass('pressed', pressed);
      if (key === 'brake') $('#pedal-brake').toggleClass('pressed', pressed);
      if (key === 'stabilize') $('#btn-stabilize').toggleClass('pressed', pressed);
    },
    resize
  };
})(window);
