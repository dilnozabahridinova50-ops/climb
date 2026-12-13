/**
 * LocalStorage Persistence & Player Progression Manager
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});
  const STORAGE_KEY = 'apex_climb_3d_save_v1';

  const DEFAULT_UPGRADES = {
    engine: 0,
    suspension: 0,
    tires: 0,
    awd: 0,
    fuel: 0,
    downforce: 0
  };

  function getDefaultSave() {
    return {
      coins: 500, // Starter pocket coins so player can feel upgrades early
      unlockedVehicles: ['buggy'],
      selectedVehicle: 'buggy',
      upgrades: {
        buggy: { ...DEFAULT_UPGRADES }
      },
      unlockedMaps: ['countryside'],
      selectedMap: 'countryside',
      bestDistances: {
        countryside: 0
      },
      stats: {
        totalRuns: 0,
        totalFlips: 0,
        totalWheelies: 0,
        totalAirSeconds: 0,
        totalCoinsEarned: 500,
        lowFuelRecoveries: 0,
        moonBest: 0
      },
      achievementsUnlocked: [],
      achievementsClaimed: [],
      shopPerks: {
        coinMagnet: false,
        stuntMultiplier: false,
        reserveTank: false,
        turboStart: false
      },
      lastDailyClaim: 0,
      settings: {
        volume: 75,
        engineSfx: true,
        sfx: true,
        quality: 'high',
        shake: true
      }
    };
  }

  function deepMerge(target, source) {
    if (!source || typeof source !== 'object') return target;
    const out = Array.isArray(target) ? target.slice() : { ...target };
    Object.keys(source).forEach((k) => {
      if (
        source[k] &&
        typeof source[k] === 'object' &&
        !Array.isArray(source[k]) &&
        target[k] &&
        typeof target[k] === 'object'
      ) {
        out[k] = deepMerge(target[k], source[k]);
      } else if (source[k] !== undefined) {
        out[k] = source[k];
      }
    });
    return out;
  }

  let data = load();

  function load() {
    const def = getDefaultSave();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return deepMerge(def, parsed);
    } catch (e) {
      return def;
    }
  }

  function save() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      // Ignore storage quota errors gracefully
    }
  }

  function ensureVehicleUpgrades(vehicleId) {
    if (!data.upgrades[vehicleId]) {
      data.upgrades[vehicleId] = { ...DEFAULT_UPGRADES };
    }
    return data.upgrades[vehicleId];
  }

  HCR.Storage = {
    get() {
      return data;
    },
    save,
    reset() {
      data = getDefaultSave();
      save();
      return data;
    },
    getCoins() {
      return Math.floor(data.coins || 0);
    },
    addCoins(amount) {
      const amt = Math.max(0, Math.floor(amount));
      data.coins += amt;
      data.stats.totalCoinsEarned += amt;
      save();
      return data.coins;
    },
    spendCoins(amount) {
      const cost = Math.max(0, Math.floor(amount));
      if (data.coins < cost) return false;
      data.coins -= cost;
      save();
      return true;
    },
    isVehicleUnlocked(id) {
      return data.unlockedVehicles.includes(id);
    },
    unlockVehicle(id) {
      if (!data.unlockedVehicles.includes(id)) {
        data.unlockedVehicles.push(id);
        ensureVehicleUpgrades(id);
        save();
      }
    },
    getSelectedVehicle() {
      if (!this.isVehicleUnlocked(data.selectedVehicle)) {
        data.selectedVehicle = 'buggy';
      }
      return data.selectedVehicle;
    },
    setSelectedVehicle(id) {
      if (this.isVehicleUnlocked(id)) {
        data.selectedVehicle = id;
        ensureVehicleUpgrades(id);
        save();
      }
    },
    getVehicleUpgrades(vehicleId) {
      return ensureVehicleUpgrades(vehicleId);
    },
    getUpgradeLevel(vehicleId, key) {
      return ensureVehicleUpgrades(vehicleId)[key] || 0;
    },
    setUpgradeLevel(vehicleId, key, level) {
      const ups = ensureVehicleUpgrades(vehicleId);
      ups[key] = level;
      save();
    },
    isMapUnlocked(id) {
      return data.unlockedMaps.includes(id);
    },
    unlockMap(id) {
      if (!data.unlockedMaps.includes(id)) {
        data.unlockedMaps.push(id);
        save();
      }
    },
    getSelectedMap() {
      if (!this.isMapUnlocked(data.selectedMap)) {
        data.selectedMap = 'countryside';
      }
      return data.selectedMap;
    },
    setSelectedMap(id) {
      if (this.isMapUnlocked(id)) {
        data.selectedMap = id;
        save();
      }
    },
    getBestDistance(mapId) {
      return Math.floor(data.bestDistances[mapId] || 0);
    },
    getOverallBestDistance() {
      let best = 0;
      Object.values(data.bestDistances).forEach((v) => {
        if (v > best) best = v;
      });
      return Math.floor(best);
    },
    updateBestDistance(mapId, distance) {
      const d = Math.floor(distance);
      const prev = this.getBestDistance(mapId);
      const isNew = d > prev;
      if (isNew) {
        data.bestDistances[mapId] = d;
        if (mapId === 'moon') {
          data.stats.moonBest = Math.max(data.stats.moonBest || 0, d);
        }
        save();
      }
      return isNew;
    }
  };
})(window);
