/**
 * Interactive 3D Garage Showroom & Upgrade Manager
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  let renderer = null;
  let scene = null;
  let camera = null;
  let turntable = null;
  let vehicleModel = null;
  let animId = null;
  let isActive = false;

  let yaw = 0.65;
  let pitch = 0.26;
  let zoom = 6.2;
  let autoRotate = true;
  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;

  function initThree() {
    if (renderer) return;
    const container = document.getElementById('garage-webgl-container');
    if (!container) return;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1120);

    camera = new THREE.PerspectiveCamera(42, Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight), 0.1, 100);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Showroom Lighting
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.85);
    scene.add(hemi);

    const spot = new THREE.SpotLight(0xffffff, 1.5, 35, Math.PI / 4, 0.45);
    spot.position.set(4, 8, 5);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    scene.add(spot);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    // Showroom Turntable Platform
    turntable = new THREE.Group();
    scene.add(turntable);

    const checkerTex = HCR.Textures.getCheckerTexture();
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.4, 3.6, 0.28, 48),
      new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.45, metalness: 0.25 })
    );
    floor.position.y = -0.14;
    floor.receiveShadow = true;
    turntable.add(floor);

    const neonRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.42, 0.045, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    neonRing.rotation.x = Math.PI / 2;
    neonRing.position.y = 0.01;
    turntable.add(neonRing);

    bindPointerControls(container);
    resize();
  }

  function bindPointerControls(el) {
    el.addEventListener('pointerdown', (e) => {
      isDragging = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      yaw -= dx * 0.011;
      pitch = Math.max(0.08, Math.min(1.05, pitch + dy * 0.008));
    });

    const stopDrag = () => {
      isDragging = false;
    };
    el.addEventListener('pointerup', stopDrag);
    el.addEventListener('pointercancel', stopDrag);

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        zoom = Math.max(3.8, Math.min(9.5, zoom + e.deltaY * 0.004));
      },
      { passive: false }
    );
  }

  function loadSelectedVehicle() {
    initThree();
    if (!turntable) return;

    if (vehicleModel) {
      turntable.remove(vehicleModel.root);
      vehicleModel = null;
    }

    const vId = HCR.Storage.getSelectedVehicle();
    const def = HCR.Vehicles.getById(vId);
    const upgrades = HCR.Storage.getVehicleUpgrades(vId);

    vehicleModel = new HCR.VehicleModel(def, upgrades);
    vehicleModel.parkForShowroom();
    turntable.add(vehicleModel.root);

    renderGarageUI();
  }

  function renderGarageUI() {
    const vId = HCR.Storage.getSelectedVehicle();
    const def = HCR.Vehicles.getById(vId);
    const upgrades = HCR.Storage.getVehicleUpgrades(vId);
    const stats = HCR.Vehicles.getComputedStats(vId, upgrades);
    const coins = HCR.Storage.getCoins();

    $('#garage-vehicle-class').text(def.vehicleClass);
    $('#garage-vehicle-name').text(def.name);
    $('#garage-vehicle-desc').text(def.desc);

    // Performance bars
    const bars = [
      { label: 'Top Speed', val: stats.ratings.speed },
      { label: 'Torque', val: stats.ratings.torque },
      { label: 'Suspension', val: stats.ratings.suspension },
      { label: 'Tire Grip', val: stats.ratings.grip },
      { label: 'Fuel Range', val: stats.ratings.fuel },
      { label: 'Stability', val: stats.ratings.stability }
    ];
    const $statsBars = $('#garage-stats-bars').empty();
    bars.forEach((b) => {
      $statsBars.append(`
        <div class="col-6 col-sm-4">
          <div class="garage-stat-item">
            <div class="d-flex justify-content-between small mb-1">
              <span class="text-secondary">${b.label}</span>
              <span class="fw-bold text-light">${b.val}%</span>
            </div>
            <div class="garage-stat-track">
              <div class="garage-stat-fill" style="width:${b.val}%"></div>
            </div>
          </div>
        </div>
      `);
    });

    // Upgrade modules
    const $list = $('#garage-upgrades-list').empty();
    HCR.Vehicles.UPGRADE_DEFS.forEach((u) => {
      const lvl = upgrades[u.key] || 0;
      const maxLvl = HCR.Vehicles.MAX_UPGRADE_LEVEL;
      const cost = HCR.Vehicles.getUpgradeCost(vId, u.key, lvl);
      const isMax = cost === null;
      const canAfford = !isMax && coins >= cost;

      let pipsHtml = '';
      for (let i = 0; i < maxLvl; i++) {
        pipsHtml += `<span class="upgrade-pip ${i < lvl ? 'filled' : ''}"></span>`;
      }

      const btnHtml = isMax
        ? `<button class="btn btn-sm btn-success w-100 fw-bold" disabled>MAXED OUT</button>`
        : `<button class="btn btn-sm ${canAfford ? 'btn-warning text-dark' : 'btn-outline-secondary'} w-100 fw-bold js-buy-upgrade" data-key="${u.key}" ${canAfford ? '' : 'data-poor="1"'}>
             <img src="assets/icons/coin.svg" alt="" style="width:15px;height:15px;margin-right:4px;"> ${cost.toLocaleString()}
           </button>`;

      $list.append(`
        <div class="col-sm-6">
          <div class="upgrade-card" data-upgrade-card="${u.key}">
            <div>
              <div class="d-flex align-items-center gap-2">
                <img src="${u.icon}" alt="${u.name}" class="icon-24">
                <div class="flex-grow-1">
                  <div class="d-flex justify-content-between align-items-center">
                    <strong class="small">${u.name}</strong>
                    <span class="badge text-bg-dark border border-secondary">Lv ${lvl}/${maxLvl}</span>
                  </div>
                </div>
              </div>
              <small class="text-secondary d-block mt-1" style="font-size:0.72rem;line-height:1.25;">${u.desc}</small>
              <div class="upgrade-pips">${pipsHtml}</div>
            </div>
            ${btnHtml}
          </div>
        </div>
      `);
    });
  }

  function buyUpgrade(key) {
    const vId = HCR.Storage.getSelectedVehicle();
    const lvl = HCR.Storage.getUpgradeLevel(vId, key);
    const cost = HCR.Vehicles.getUpgradeCost(vId, key, lvl);
    if (cost === null) return;

    if (!HCR.Storage.spendCoins(cost)) {
      HCR.Audio.playClick();
      HCR.UI.showToast('Not enough coins for this upgrade!', 'danger');
      return;
    }

    HCR.Storage.setUpgradeLevel(vId, key, lvl + 1);
    HCR.Audio.playUpgrade();
    HCR.UI.refreshCoinBalances();
    loadSelectedVehicle();

    const $card = $(`[data-upgrade-card="${key}"]`);
    $card.addClass('upgraded-flash');
    setTimeout(() => $card.removeClass('upgraded-flash'), 480);
  }

  function cycleOwnedVehicle(dir) {
    const unlocked = HCR.Storage.get().unlockedVehicles;
    if (unlocked.length <= 1) {
      HCR.UI.showToast('Unlock more vehicles in the Vehicles menu!', 'info');
      return;
    }
    const cur = HCR.Storage.getSelectedVehicle();
    const idx = unlocked.indexOf(cur);
    const nextIdx = (idx + dir + unlocked.length) % unlocked.length;
    HCR.Storage.setSelectedVehicle(unlocked[nextIdx]);
    HCR.Audio.playClick();
    loadSelectedVehicle();
  }

  function resize() {
    if (!renderer || !camera) return;
    const container = document.getElementById('garage-webgl-container');
    if (!container || container.clientWidth === 0) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function loop() {
    if (!isActive) return;
    animId = requestAnimationFrame(loop);

    if (autoRotate && !isDragging) {
      yaw += 0.006;
    }

    if (camera) {
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * zoom,
        Math.sin(pitch) * zoom + 0.8,
        Math.cos(yaw) * Math.cos(pitch) * zoom
      );
      camera.lookAt(0, 0.72, 0);
    }

    renderer.render(scene, camera);
  }

  HCR.Garage = {
    open() {
      isActive = true;
      initThree();
      resize();
      loadSelectedVehicle();
      if (!animId) loop();
    },
    close() {
      isActive = false;
      if (animId) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    },
    resize,
    toggleSpin() {
      autoRotate = !autoRotate;
      $('#btn-garage-spin').toggleClass('active', autoRotate);
    },
    buyUpgrade,
    cycleOwnedVehicle,
    refresh: loadSelectedVehicle
  };
})(window);
