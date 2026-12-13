/**
 * UI Navigation, Vehicles/Maps/Shop/Achievements/Settings Screens & Animated Menu Backdrop
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  const ACHIEVEMENTS = [
    { id: 'first_run', title: 'First Trail', desc: 'Complete your first race', reward: 250, check: (s) => s.stats.totalRuns >= 1, progress: (s) => [Math.min(1, s.stats.totalRuns), 1] },
    { id: 'dist_250', title: 'Hill Climber', desc: 'Reach 250m in a single run', reward: 400, check: () => HCR.Storage.getOverallBestDistance() >= 250, progress: () => [Math.min(250, HCR.Storage.getOverallBestDistance()), 250] },
    { id: 'dist_600', title: 'Peak Conqueror', desc: 'Reach 600m in a single run', reward: 900, check: () => HCR.Storage.getOverallBestDistance() >= 600, progress: () => [Math.min(600, HCR.Storage.getOverallBestDistance()), 600] },
    { id: 'dist_1200', title: 'Legend of the Ridge', desc: 'Reach 1,200m in a single run', reward: 2200, check: () => HCR.Storage.getOverallBestDistance() >= 1200, progress: () => [Math.min(1200, HCR.Storage.getOverallBestDistance()), 1200] },
    { id: 'flips_5', title: 'Acrobat', desc: 'Land 5 flips across runs', reward: 500, check: (s) => s.stats.totalFlips >= 5, progress: (s) => [Math.min(5, s.stats.totalFlips), 5] },
    { id: 'flips_25', title: 'Flip Master', desc: 'Land 25 flips across runs', reward: 1500, check: (s) => s.stats.totalFlips >= 25, progress: (s) => [Math.min(25, s.stats.totalFlips), 25] },
    { id: 'wheelie_5', title: 'Wheelie King', desc: 'Pull off 5 wheelie bonuses', reward: 600, check: (s) => s.stats.totalWheelies >= 5, progress: (s) => [Math.min(5, s.stats.totalWheelies), 5] },
    { id: 'coins_5k', title: 'Treasure Hunter', desc: 'Earn 5,000 total coins', reward: 750, check: (s) => s.stats.totalCoinsEarned >= 5000, progress: (s) => [Math.min(5000, s.stats.totalCoinsEarned), 5000] },
    { id: 'fuel_saver', title: 'Running on Fumes', desc: 'Refuel after low-fuel warning', reward: 450, check: (s) => s.stats.lowFuelRecoveries >= 1, progress: (s) => [Math.min(1, s.stats.lowFuelRecoveries), 1] },
    { id: 'fleet_3', title: 'Collector', desc: 'Unlock 3 different vehicles', reward: 1200, check: (s) => s.unlockedVehicles.length >= 3, progress: (s) => [Math.min(3, s.unlockedVehicles.length), 3] },
    { id: 'maps_4', title: 'World Traveler', desc: 'Unlock 4 world maps', reward: 1200, check: (s) => s.unlockedMaps.length >= 4, progress: (s) => [Math.min(4, s.unlockedMaps.length), 4] },
    { id: 'moon_500', title: 'Lunar Explorer', desc: 'Reach 500m on the Moon map', reward: 2500, check: (s) => (s.stats.moonBest || 0) >= 500, progress: (s) => [Math.min(500, s.stats.moonBest || 0), 500] }
  ];

  const SHOP_PERKS = [
    { key: 'coinMagnet', name: 'Coin Magnet', price: 2000, icon: 'bi-magnet-fill text-warning', desc: 'Automatically pulls nearby coins within 5.6m toward your vehicle.' },
    { key: 'stuntMultiplier', name: '2x Stunt Multiplier', price: 3500, icon: 'bi-stars text-info', desc: 'Doubles all coin bonuses from Backflips, Frontflips, Air Time, and Wheelies.' },
    { key: 'reserveTank', name: 'Reserve Fuel Tank', price: 2800, icon: 'bi-fuel-pump-fill text-danger', desc: 'Adds +25 extra base fuel capacity to every vehicle in your fleet.' },
    { key: 'turboStart', name: 'Launch Nitro', price: 2400, icon: 'bi-lightning-charge-fill text-success', desc: 'Triggers a 3.2-second torque & top-speed boost at the start of every race.' }
  ];

  let currentScreen = 'menu';
  let menuBgAnim = null;
  let menuBgPhase = 0;

  function showToast(message, variant = 'warning') {
    const bgMap = {
      warning: 'text-bg-warning text-dark',
      success: 'text-bg-success text-white',
      danger: 'text-bg-danger text-white',
      info: 'text-bg-info text-dark'
    };
    const id = 'toast-' + Date.now();
    const html = `
      <div id="${id}" class="toast align-items-center ${bgMap[variant] || bgMap.info} border-0" role="alert">
        <div class="d-flex">
          <div class="toast-body fw-semibold">${message}</div>
          <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast"></button>
        </div>
      </div>`;
    const $el = $(html).appendTo('#app-toast-container');
    const toast = new bootstrap.Toast($el[0], { delay: 2400 });
    toast.show();
    $el.on('hidden.bs.toast', () => $el.remove());
  }

  function refreshCoinBalances() {
    $('.js-coin-balance').text(HCR.Storage.getCoins().toLocaleString());
  }

  function navigate(target) {
    currentScreen = target;
    $('.app-screen').removeClass('active');
    $(`#screen-${target}`).addClass('active');

    if (target !== 'garage') HCR.Garage.close();
    if (target !== 'game') HCR.Game.stop();

    const showTopbar = target !== 'menu' && target !== 'game';
    $('#global-topbar').toggleClass('d-none', !showTopbar);

    const titles = {
      garage: '3D GARAGE',
      vehicles: 'VEHICLES',
      maps: 'WORLD MAPS',
      shop: 'MECHANIC SHOP',
      achievements: 'ACHIEVEMENTS',
      settings: 'SETTINGS'
    };
    $('#topbar-title').text(titles[target] || '');

    refreshCoinBalances();

    if (target === 'menu') {
      renderMainMenu();
      startMenuBg();
    } else {
      stopMenuBg();
    }

    if (target === 'garage') HCR.Garage.open();
    if (target === 'vehicles') renderVehicles();
    if (target === 'maps') renderMaps();
    if (target === 'shop') renderShop();
    if (target === 'achievements') renderAchievements();
    if (target === 'settings') renderSettings();
    if (target === 'game') HCR.Game.startRun();
  }

  function renderMainMenu() {
    const save = HCR.Storage.get();
    const vDef = HCR.Vehicles.getById(HCR.Storage.getSelectedVehicle());
    const mDef = HCR.Maps.getById(HCR.Storage.getSelectedMap());

    $('#menu-best-distance').text(HCR.Storage.getOverallBestDistance().toLocaleString() + ' m');
    $('#menu-total-runs').text(save.stats.totalRuns + ' Runs');
    $('#menu-active-vehicle').text(vDef.name);
    $('#menu-active-map').text(mDef.name);
    $('#menu-ach-count').text(`${save.achievementsUnlocked.length} / ${ACHIEVEMENTS.length} Unlocked`);
  }

  function renderVehicles() {
    const $grid = $('#vehicles-grid').empty();
    const selectedId = HCR.Storage.getSelectedVehicle();
    const coins = HCR.Storage.getCoins();

    HCR.Vehicles.CATALOG.forEach((v) => {
      const unlocked = HCR.Storage.isVehicleUnlocked(v.id);
      const isSelected = v.id === selectedId;
      const stats = HCR.Vehicles.getComputedStats(v.id);
      const canAfford = coins >= v.price;

      let actionHtml = '';
      if (isSelected) {
        actionHtml = `
          <div class="d-flex gap-2">
            <button class="btn btn-success flex-grow-1 fw-bold" disabled><i class="bi bi-check2-circle me-1"></i> SELECTED</button>
            <button class="btn btn-outline-warning fw-bold js-open-garage-for" data-id="${v.id}">Garage</button>
          </div>`;
      } else if (unlocked) {
        actionHtml = `
          <div class="d-flex gap-2">
            <button class="btn btn-info text-dark flex-grow-1 fw-bold js-select-vehicle" data-id="${v.id}">SELECT</button>
            <button class="btn btn-outline-warning fw-bold js-open-garage-for" data-id="${v.id}">Garage</button>
          </div>`;
      } else {
        actionHtml = `
          <button class="btn ${canAfford ? 'btn-warning text-dark' : 'btn-outline-secondary'} w-100 fw-bold js-buy-vehicle" data-id="${v.id}">
            <i class="bi bi-lock-fill me-1"></i> UNLOCK — ${v.price.toLocaleString()} Coins
          </button>`;
      }

      $grid.append(`
        <div class="col-md-6 col-xl-4">
          <div class="catalog-card ${isSelected ? 'selected-card' : ''}">
            <div class="vehicle-swatch-banner">
              <div>
                <span class="badge text-bg-dark border border-secondary mb-1">${v.vehicleClass}</span>
                <h4 class="mb-0">${v.name}</h4>
              </div>
              <div style="width:44px;height:44px;border-radius:12px;background:${v.color};border:3px solid ${v.accentColor};box-shadow:0 4px 14px rgba(0,0,0,0.4);"></div>
            </div>
            <div class="p-3 d-flex flex-column flex-grow-1 justify-content-between">
              <div>
                <p class="text-secondary small mb-3">${v.desc}</p>
                <div class="row g-2 mb-3 small">
                  <div class="col-6">
                    <div class="d-flex justify-content-between"><span>Speed</span><span>${stats.ratings.speed}%</span></div>
                    <div class="stat-mini-bar"><div class="stat-mini-fill" style="width:${stats.ratings.speed}%"></div></div>
                  </div>
                  <div class="col-6">
                    <div class="d-flex justify-content-between"><span>Torque</span><span>${stats.ratings.torque}%</span></div>
                    <div class="stat-mini-bar"><div class="stat-mini-fill" style="width:${stats.ratings.torque}%"></div></div>
                  </div>
                  <div class="col-6">
                    <div class="d-flex justify-content-between"><span>Grip</span><span>${stats.ratings.grip}%</span></div>
                    <div class="stat-mini-bar"><div class="stat-mini-fill" style="width:${stats.ratings.grip}%"></div></div>
                  </div>
                  <div class="col-6">
                    <div class="d-flex justify-content-between"><span>Suspension</span><span>${stats.ratings.suspension}%</span></div>
                    <div class="stat-mini-bar"><div class="stat-mini-fill" style="width:${stats.ratings.suspension}%"></div></div>
                  </div>
                </div>
              </div>
              ${actionHtml}
            </div>
          </div>
        </div>
      `);
    });
  }

  function renderMaps() {
    const $grid = $('#maps-grid').empty();
    const selectedId = HCR.Storage.getSelectedMap();
    const coins = HCR.Storage.getCoins();

    HCR.Maps.CATALOG.forEach((m) => {
      const unlocked = HCR.Storage.isMapUnlocked(m.id);
      const isSelected = m.id === selectedId;
      const best = HCR.Storage.getBestDistance(m.id);
      const canAfford = coins >= m.price;

      const gravLabel = m.gravity > -12 ? 'Low Gravity' : 'Earth Gravity';
      const gripLabel = m.frictionMult < 0.8 ? 'Slippery Ice' : m.frictionMult > 1.15 ? 'High Grip' : 'Normal Grip';

      let actionHtml = '';
      if (isSelected) {
        actionHtml = `
          <div class="d-flex gap-2">
            <button class="btn btn-success flex-grow-1 fw-bold" disabled><i class="bi bi-check2-circle me-1"></i> SELECTED</button>
            <button class="btn btn-warning text-dark fw-bold js-play-map" data-id="${m.id}"><i class="bi bi-play-fill"></i> RACE</button>
          </div>`;
      } else if (unlocked) {
        actionHtml = `
          <div class="d-flex gap-2">
            <button class="btn btn-info text-dark flex-grow-1 fw-bold js-select-map" data-id="${m.id}">SELECT</button>
            <button class="btn btn-warning text-dark fw-bold js-play-map" data-id="${m.id}"><i class="bi bi-play-fill"></i> RACE</button>
          </div>`;
      } else {
        actionHtml = `
          <button class="btn ${canAfford ? 'btn-warning text-dark' : 'btn-outline-secondary'} w-100 fw-bold js-buy-map" data-id="${m.id}">
            <i class="bi bi-lock-fill me-1"></i> UNLOCK — ${m.price.toLocaleString()} Coins
          </button>`;
      }

      $grid.append(`
        <div class="col-md-6 col-xl-3">
          <div class="catalog-card ${isSelected ? 'selected-card' : ''}">
            <div class="map-banner" style="background: linear-gradient(180deg, ${m.skyTop} 0%, ${m.skyBottom} 55%, ${m.groundTop} 100%);">
              <div class="d-flex justify-content-between align-items-center">
                <span class="badge text-bg-dark bg-opacity-75">${gravLabel}</span>
                <span class="badge text-bg-dark bg-opacity-75">${gripLabel}</span>
              </div>
              <div>
                <h4 class="mb-0 text-white">${m.name}</h4>
                <small class="text-warning fw-bold">Best: ${best.toLocaleString()} m</small>
              </div>
            </div>
            <div class="p-3 d-flex flex-column flex-grow-1 justify-content-between">
              <p class="text-secondary small mb-3">${m.desc}</p>
              ${actionHtml}
            </div>
          </div>
        </div>
      `);
    });
  }

  function renderShop() {
    const $grid = $('#shop-grid').empty();
    const save = HCR.Storage.get();
    const coins = HCR.Storage.getCoins();
    const now = Date.now();
    const cooldownMs = 12 * 60 * 60 * 1000;
    const elapsed = now - (save.lastDailyClaim || 0);
    const canClaimDaily = elapsed >= cooldownMs;
    const remHours = Math.ceil((cooldownMs - elapsed) / (60 * 60 * 1000));

    // Daily Bonus Card
    $grid.append(`
      <div class="col-md-6 col-xl-4">
        <div class="catalog-card border-warning">
          <div class="p-4 d-flex flex-column flex-grow-1 justify-content-between">
            <div>
              <div class="d-flex align-items-center gap-3 mb-2">
                <img src="assets/icons/coin.svg" alt="Bonus" class="icon-32">
                <div>
                  <span class="badge text-bg-warning text-dark">FREE SUPPLY DROP</span>
                  <h4 class="mb-0 mt-1">+1,000 Coins</h4>
                </div>
              </div>
              <p class="text-secondary small">Claim a mechanic pit-stop bonus every 12 hours to fund new rides and upgrades.</p>
            </div>
            <button id="btn-claim-daily" class="btn ${canClaimDaily ? 'btn-warning text-dark' : 'btn-outline-secondary'} w-100 fw-bold" ${canClaimDaily ? '' : 'disabled'}>
              ${canClaimDaily ? '<i class="bi bi-gift-fill me-1"></i> CLAIM +1,000 COINS' : `Next Drop in ~${remHours}h`}
            </button>
          </div>
        </div>
      </div>
    `);

    SHOP_PERKS.forEach((p) => {
      const owned = !!save.shopPerks[p.key];
      const canAfford = coins >= p.price;
      $grid.append(`
        <div class="col-md-6 col-xl-4">
          <div class="catalog-card ${owned ? 'selected-card' : ''}">
            <div class="p-4 d-flex flex-column flex-grow-1 justify-content-between">
              <div>
                <div class="d-flex align-items-center gap-3 mb-2">
                  <i class="bi ${p.icon} fs-1"></i>
                  <div>
                    <span class="badge text-bg-dark border border-secondary">PERMANENT PERK</span>
                    <h4 class="mb-0 mt-1">${p.name}</h4>
                  </div>
                </div>
                <p class="text-secondary small">${p.desc}</p>
              </div>
              ${
                owned
                  ? `<button class="btn btn-success w-100 fw-bold" disabled><i class="bi bi-check-circle-fill me-1"></i> ACTIVE</button>`
                  : `<button class="btn ${canAfford ? 'btn-info text-dark' : 'btn-outline-secondary'} w-100 fw-bold js-buy-perk" data-key="${p.key}" data-price="${p.price}">
                       BUY — ${p.price.toLocaleString()} Coins
                     </button>`
              }
            </div>
          </div>
        </div>
      `);
    });
  }

  function evaluateAchievements() {
    const save = HCR.Storage.get();
    const newly = [];
    ACHIEVEMENTS.forEach((a) => {
      if (!save.achievementsUnlocked.includes(a.id) && a.check(save)) {
        save.achievementsUnlocked.push(a.id);
        newly.push(a);
      }
    });
    if (newly.length > 0) {
      HCR.Storage.save();
      HCR.Audio.playAchievement();
    }
    return newly;
  }

  function renderAchievements() {
    evaluateAchievements();
    const save = HCR.Storage.get();
    $('#ach-summary-badge').text(`${save.achievementsUnlocked.length} / ${ACHIEVEMENTS.length}`);
    const $grid = $('#achievements-grid').empty();

    ACHIEVEMENTS.forEach((a) => {
      const unlocked = save.achievementsUnlocked.includes(a.id);
      const claimed = save.achievementsClaimed.includes(a.id);
      const [cur, max] = a.progress(save);
      const pct = Math.min(100, Math.round((cur / max) * 100));

      let btnHtml = `<span class="badge text-bg-dark border border-secondary">Reward: ${a.reward}</span>`;
      if (claimed) {
        btnHtml = `<span class="badge text-bg-success"><i class="bi bi-check2"></i> Claimed</span>`;
      } else if (unlocked) {
        btnHtml = `<button class="btn btn-sm btn-warning text-dark fw-bold js-claim-ach" data-id="${a.id}" data-reward="${a.reward}">Claim +${a.reward}</button>`;
      }

      $grid.append(`
        <div class="col-md-6">
          <div class="ach-card ${unlocked ? 'ach-unlocked' : ''}">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
              <div>
                <h5 class="mb-0">${a.title}</h5>
                <small class="text-secondary">${a.desc}</small>
              </div>
              ${btnHtml}
            </div>
            <div class="stat-mini-bar">
              <div class="stat-mini-fill" style="width:${pct}%"></div>
            </div>
            <small class="text-secondary d-block mt-1">${cur.toLocaleString()} / ${max.toLocaleString()}</small>
          </div>
        </div>
      `);
    });
  }

  function renderSettings() {
    const s = HCR.Storage.get().settings;
    $('#setting-volume').val(s.volume);
    $('#setting-volume-val').text(s.volume + '%');
    $('#setting-engine-sfx').prop('checked', !!s.engineSfx);
    $('#setting-sfx').prop('checked', !!s.sfx);
    $('#setting-quality').val(s.quality || 'high');
    $('#setting-shake').prop('checked', !!s.shake);
  }

  // Animated 2D Canvas rolling hills backdrop for Main Menu
  function startMenuBg() {
    const canvas = document.getElementById('menu-bg-canvas');
    if (!canvas) return;
    if (menuBgAnim) return;

    const draw = () => {
      menuBgAnim = requestAnimationFrame(draw);
      const w = (canvas.width = window.innerWidth);
      const h = (canvas.height = window.innerHeight);
      const ctx = canvas.getContext('2d');
      menuBgPhase += 0.012;

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#090d16');
      sky.addColorStop(0.6, '#1e293b');
      sky.addColorStop(1, '#0f172a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // 3 layered parallax hills
      const layers = [
        { amp: 48, freq: 0.004, speed: 0.6, base: h * 0.66, color: '#1e293b' },
        { amp: 62, freq: 0.0055, speed: 1.0, base: h * 0.76, color: '#14532d' },
        { amp: 42, freq: 0.0075, speed: 1.45, base: h * 0.87, color: '#166534' }
      ];
      layers.forEach((l) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) {
          const y = l.base + Math.sin(x * l.freq + menuBgPhase * l.speed) * l.amp + Math.cos(x * l.freq * 0.4) * 20;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = l.color;
        ctx.fill();
      });
    };
    draw();
  }

  function stopMenuBg() {
    if (menuBgAnim) {
      cancelAnimationFrame(menuBgAnim);
      menuBgAnim = null;
    }
  }

  function bindEvents() {
    // Navigation buttons
    $(document).on('click', '.js-nav-btn', function () {
      HCR.Audio.unlock();
      HCR.Audio.playClick();
      navigate($(this).data('target'));
    });

    $('#btn-back-menu').on('click', () => {
      HCR.Audio.playClick();
      navigate('menu');
    });

    $('#btn-menu-play, #btn-topbar-play, #btn-garage-play').on('click', () => {
      HCR.Audio.unlock();
      HCR.Audio.playClick();
      navigate('game');
    });

    // Garage actions
    $(document).on('click', '.js-buy-upgrade', function () {
      HCR.Garage.buyUpgrade($(this).data('key'));
    });
    $('#btn-garage-prev').on('click', () => HCR.Garage.cycleOwnedVehicle(-1));
    $('#btn-garage-next').on('click', () => HCR.Garage.cycleOwnedVehicle(1));
    $('#btn-garage-spin').on('click', () => HCR.Garage.toggleSpin());

    // Vehicles actions
    $(document).on('click', '.js-select-vehicle', function () {
      HCR.Storage.setSelectedVehicle($(this).data('id'));
      HCR.Audio.playClick();
      renderVehicles();
    });
    $(document).on('click', '.js-open-garage-for', function () {
      const id = $(this).data('id');
      if (HCR.Storage.isVehicleUnlocked(id)) {
        HCR.Storage.setSelectedVehicle(id);
      }
      HCR.Audio.playClick();
      navigate('garage');
    });
    $(document).on('click', '.js-buy-vehicle', function () {
      const id = $(this).data('id');
      const v = HCR.Vehicles.getById(id);
      if (!HCR.Storage.spendCoins(v.price)) {
        HCR.Audio.playClick();
        showToast(`Need ${v.price.toLocaleString()} coins to unlock ${v.name}!`, 'danger');
        return;
      }
      HCR.Storage.unlockVehicle(id);
      HCR.Storage.setSelectedVehicle(id);
      HCR.Audio.playUnlock();
      refreshCoinBalances();
      evaluateAchievements();
      renderVehicles();
      showToast(`${v.name} unlocked and selected!`, 'success');
    });

    // Maps actions
    $(document).on('click', '.js-select-map', function () {
      HCR.Storage.setSelectedMap($(this).data('id'));
      HCR.Audio.playClick();
      renderMaps();
    });
    $(document).on('click', '.js-play-map', function () {
      HCR.Storage.setSelectedMap($(this).data('id'));
      HCR.Audio.playClick();
      navigate('game');
    });
    $(document).on('click', '.js-buy-map', function () {
      const id = $(this).data('id');
      const m = HCR.Maps.getById(id);
      if (!HCR.Storage.spendCoins(m.price)) {
        HCR.Audio.playClick();
        showToast(`Need ${m.price.toLocaleString()} coins to unlock ${m.name}!`, 'danger');
        return;
      }
      HCR.Storage.unlockMap(id);
      HCR.Storage.setSelectedMap(id);
      HCR.Audio.playUnlock();
      refreshCoinBalances();
      evaluateAchievements();
      renderMaps();
      showToast(`${m.name} map unlocked!`, 'success');
    });

    // Shop actions
    $(document).on('click', '#btn-claim-daily', function () {
      const save = HCR.Storage.get();
      save.lastDailyClaim = Date.now();
      HCR.Storage.addCoins(1000);
      HCR.Audio.playUnlock();
      refreshCoinBalances();
      renderShop();
      showToast('+1,000 Coins claimed!', 'success');
    });

    $(document).on('click', '.js-buy-perk', function () {
      const key = $(this).data('key');
      const price = Number($(this).data('price'));
      if (!HCR.Storage.spendCoins(price)) {
        HCR.Audio.playClick();
        showToast('Not enough coins for this perk!', 'danger');
        return;
      }
      HCR.Storage.get().shopPerks[key] = true;
      HCR.Storage.save();
      HCR.Audio.playUnlock();
      refreshCoinBalances();
      renderShop();
      showToast('Perk activated!', 'success');
    });

    // Achievements claim
    $(document).on('click', '.js-claim-ach', function () {
      const id = $(this).data('id');
      const reward = Number($(this).data('reward'));
      const save = HCR.Storage.get();
      if (!save.achievementsClaimed.includes(id)) {
        save.achievementsClaimed.push(id);
        HCR.Storage.addCoins(reward);
        HCR.Audio.playUnlock();
        refreshCoinBalances();
        renderAchievements();
        showToast(`Achievement reward +${reward} Coins!`, 'success');
      }
    });

    // Settings
    $('#setting-volume').on('input', function () {
      const val = Number($(this).val());
      $('#setting-volume-val').text(val + '%');
      HCR.Storage.get().settings.volume = val;
      HCR.Storage.save();
      HCR.Audio.applySettings();
    });
    $('#setting-engine-sfx').on('change', function () {
      HCR.Storage.get().settings.engineSfx = $(this).is(':checked');
      HCR.Storage.save();
      HCR.Audio.applySettings();
    });
    $('#setting-sfx').on('change', function () {
      HCR.Storage.get().settings.sfx = $(this).is(':checked');
      HCR.Storage.save();
    });
    $('#setting-quality').on('change', function () {
      HCR.Storage.get().settings.quality = $(this).val();
      HCR.Storage.save();
    });
    $('#setting-shake').on('change', function () {
      HCR.Storage.get().settings.shake = $(this).is(':checked');
      HCR.Storage.save();
    });
    $('#btn-reset-save').on('click', function () {
      if (global.confirm('Reset all coins, vehicles, upgrades, maps, and records?')) {
        HCR.Storage.reset();
        refreshCoinBalances();
        renderSettings();
        showToast('Save data reset to default.', 'info');
      }
    });

    // Pause & Game Over buttons
    $('#btn-game-pause').on('click', () => HCR.Game.pause());
    $('#btn-pause-resume').on('click', () => HCR.Game.resume());
    $('#btn-pause-restart, #btn-go-restart').on('click', () => {
      HCR.Audio.playClick();
      HCR.Game.restart();
    });
    $('#btn-pause-garage, #btn-go-garage').on('click', () => {
      HCR.Audio.playClick();
      navigate('garage');
    });
    $('#btn-pause-menu, #btn-go-menu').on('click', () => {
      HCR.Audio.playClick();
      navigate('menu');
    });
  }

  HCR.UI = {
    init() {
      bindEvents();
      navigate('menu');
    },
    navigate,
    getCurrentScreen() {
      return currentScreen;
    },
    refreshCoinBalances,
    showToast,
    evaluateAchievements
  };
})(window);
