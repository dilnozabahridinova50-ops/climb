/**
 * Vehicle Catalog, Physics Specifications & Upgrade Formulas
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  const MAX_UPGRADE_LEVEL = 10;

  const UPGRADE_DEFS = [
    {
      key: 'engine',
      name: 'Engine',
      icon: 'assets/icons/engine.svg',
      desc: 'Boosts torque, acceleration, and top speed',
      baseCost: 220,
      costMult: 1.55
    },
    {
      key: 'suspension',
      name: 'Suspension',
      icon: 'assets/icons/suspension.svg',
      desc: 'Improves shock absorption, travel, and bump stability',
      baseCost: 200,
      costMult: 1.5
    },
    {
      key: 'tires',
      name: 'Tires',
      icon: 'assets/icons/tires.svg',
      desc: 'Increases hill-climbing traction on mud, sand, and ice',
      baseCost: 210,
      costMult: 1.52
    },
    {
      key: 'awd',
      name: '4WD',
      icon: 'assets/icons/awd.svg',
      desc: 'Transfers power to both front and rear wheels',
      baseCost: 250,
      costMult: 1.58
    },
    {
      key: 'fuel',
      name: 'Fuel Capacity',
      icon: 'assets/icons/fuel.svg',
      desc: 'Expands tank size and improves fuel efficiency',
      baseCost: 180,
      costMult: 1.48
    },
    {
      key: 'downforce',
      name: 'Downforce',
      icon: 'assets/icons/downforce.svg',
      desc: 'Keeps tires planted over high-speed crests and stabilizes jumps',
      baseCost: 230,
      costMult: 1.54
    }
  ];

  const VEHICLE_CATALOG = [
    {
      id: 'buggy',
      name: 'Trail Buggy',
      vehicleClass: 'ALL-TERRAIN',
      price: 0,
      color: '#ef4444',
      accentColor: '#facc15',
      bodyStyle: 'buggy',
      soundPreset: 'buggy',
      desc: 'Light open-cage climber with balanced handling and nimble jump flips.',
      base: {
        mass: 240,
        torque: 5400,
        maxSpeed: 28, // m/s (~100 km/h scaled)
        wheelRadius: 0.56,
        wheelBase: 2.35,
        chassisWidth: 2.55,
        chassisHeight: 0.72,
        suspensionRest: 0.58,
        suspensionStiffness: 6400,
        suspensionDamping: 780,
        grip: 1.05,
        awdRatio: 0.25, // 25% front bias at level 0
        airControl: 11.5,
        downforce: 1.4,
        fuelMax: 100,
        fuelBurn: 2.85,
        headOffsetY: 1.08,
        headOffsetX: -0.1
      }
    },
    {
      id: 'dune',
      name: 'Dune Raider',
      vehicleClass: 'DESERT STUNT',
      price: 3500,
      color: '#f97316',
      accentColor: '#38bdf8',
      bodyStyle: 'dune',
      soundPreset: 'dune',
      desc: 'Featherweight sand rail built for huge air time and rapid mid-air spins.',
      base: {
        mass: 195,
        torque: 5800,
        maxSpeed: 31,
        wheelRadius: 0.54,
        wheelBase: 2.45,
        chassisWidth: 2.6,
        chassisHeight: 0.64,
        suspensionRest: 0.66,
        suspensionStiffness: 5600,
        suspensionDamping: 720,
        grip: 1.02,
        awdRatio: 0.2,
        airControl: 14.5,
        downforce: 1.15,
        fuelMax: 95,
        fuelBurn: 2.75,
        headOffsetY: 1.02,
        headOffsetX: -0.12
      }
    },
    {
      id: 'jeep',
      name: 'Trailblazer 4x4',
      vehicleClass: 'OFF-ROAD SUV',
      price: 8000,
      color: '#22c55e',
      accentColor: '#f8fafc',
      bodyStyle: 'jeep',
      soundPreset: 'jeep',
      desc: 'Rugged 4x4 truck with heavy climbing torque, roll-bar protection, and steady traction.',
      base: {
        mass: 310,
        torque: 7300,
        maxSpeed: 29,
        wheelRadius: 0.64,
        wheelBase: 2.65,
        chassisWidth: 2.9,
        chassisHeight: 0.84,
        suspensionRest: 0.65,
        suspensionStiffness: 8200,
        suspensionDamping: 980,
        grip: 1.24,
        awdRatio: 0.45,
        airControl: 9.8,
        downforce: 1.75,
        fuelMax: 120,
        fuelBurn: 3.1,
        headOffsetY: 1.15,
        headOffsetX: -0.15
      }
    },
    {
      id: 'monster',
      name: 'Mud Crusher',
      vehicleClass: 'MONSTER TRUCK',
      price: 16000,
      color: '#a855f7',
      accentColor: '#fde047',
      bodyStyle: 'monster',
      soundPreset: 'monster',
      desc: 'Colossal tires and long-travel shocks that flatten jagged rocks and deep valleys.',
      base: {
        mass: 410,
        torque: 9600,
        maxSpeed: 30,
        wheelRadius: 0.86,
        wheelBase: 2.85,
        chassisWidth: 3.0,
        chassisHeight: 0.92,
        suspensionRest: 0.86,
        suspensionStiffness: 10800,
        suspensionDamping: 1280,
        grip: 1.38,
        awdRatio: 0.5,
        airControl: 10.6,
        downforce: 2.1,
        fuelMax: 130,
        fuelBurn: 3.35,
        headOffsetY: 1.25,
        headOffsetX: -0.1
      }
    },
    {
      id: 'supercar',
      name: 'Apex GT',
      vehicleClass: 'RALLY HYPERCAR',
      price: 28000,
      color: '#0ea5e9',
      accentColor: '#f43f5e',
      bodyStyle: 'supercar',
      soundPreset: 'supercar',
      desc: 'Blistering speed machine with aggressive aero downforce and razor-sharp throttle.',
      base: {
        mass: 265,
        torque: 8400,
        maxSpeed: 39,
        wheelRadius: 0.52,
        wheelBase: 2.7,
        chassisWidth: 3.05,
        chassisHeight: 0.58,
        suspensionRest: 0.46,
        suspensionStiffness: 9200,
        suspensionDamping: 1050,
        grip: 1.32,
        awdRatio: 0.4,
        airControl: 12.2,
        downforce: 3.2,
        fuelMax: 110,
        fuelBurn: 3.25,
        headOffsetY: 0.92,
        headOffsetX: -0.08
      }
    },
    {
      id: 'rover',
      name: 'Lunar Rover',
      vehicleClass: 'SPACE EXPLORER',
      price: 45000,
      color: '#e2e8f0',
      accentColor: '#38bdf8',
      bodyStyle: 'rover',
      soundPreset: 'rover',
      desc: 'High-tech electric crawler with ultra-high grip, gyro air control, and massive battery.',
      base: {
        mass: 290,
        torque: 8800,
        maxSpeed: 34,
        wheelRadius: 0.68,
        wheelBase: 2.95,
        chassisWidth: 3.15,
        chassisHeight: 0.74,
        suspensionRest: 0.74,
        suspensionStiffness: 8600,
        suspensionDamping: 1080,
        grip: 1.52,
        awdRatio: 0.5,
        airControl: 15.2,
        downforce: 2.5,
        fuelMax: 165,
        fuelBurn: 2.25,
        headOffsetY: 1.08,
        headOffsetX: 0.05
      }
    }
  ];

  function getVehicleById(id) {
    return VEHICLE_CATALOG.find((v) => v.id === id) || VEHICLE_CATALOG[0];
  }

  function getUpgradeCost(vehicleId, upgradeKey, currentLevel) {
    if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
    const def = UPGRADE_DEFS.find((u) => u.key === upgradeKey);
    const vehicle = getVehicleById(vehicleId);
    const vehicleMult = 1 + (vehicle.price / 24000);
    return Math.round(def.baseCost * Math.pow(def.costMult, currentLevel) * vehicleMult / 10) * 10;
  }

  function getComputedStats(vehicleId, upgradesObj) {
    const v = getVehicleById(vehicleId);
    const up = upgradesObj || HCR.Storage.getVehicleUpgrades(vehicleId);
    const b = v.base;

    const engLvl = up.engine || 0;
    const suspLvl = up.suspension || 0;
    const tireLvl = up.tires || 0;
    const awdLvl = up.awd || 0;
    const fuelLvl = up.fuel || 0;
    const dfLvl = up.downforce || 0;

    const perks = HCR.Storage.get().shopPerks || {};
    const reserveBonus = perks.reserveTank ? 25 : 0;

    const torque = b.torque * (1 + engLvl * 0.085);
    const maxSpeed = b.maxSpeed * (1 + engLvl * 0.045);
    const suspensionStiffness = b.suspensionStiffness * (1 + suspLvl * 0.065);
    const suspensionDamping = b.suspensionDamping * (1 + suspLvl * 0.085);
    const suspensionRest = b.suspensionRest * (1 + suspLvl * 0.02);
    const grip = b.grip * (1 + tireLvl * 0.075);
    const awdRatio = Math.min(0.5, b.awdRatio + awdLvl * ((0.5 - b.awdRatio) / MAX_UPGRADE_LEVEL));
    const fuelMax = (b.fuelMax + reserveBonus) * (1 + fuelLvl * 0.095);
    const fuelBurn = b.fuelBurn * Math.max(0.62, 1 - fuelLvl * 0.025);
    const downforce = b.downforce * (1 + dfLvl * 0.14);
    const airControl = b.airControl * (1 + dfLvl * 0.035);

    return {
      ...b,
      torque,
      maxSpeed,
      suspensionStiffness,
      suspensionDamping,
      suspensionRest,
      grip,
      awdRatio,
      fuelMax,
      fuelBurn,
      downforce,
      airControl,
      // Normalized UI ratings (0-100)
      ratings: {
        speed: Math.min(100, Math.round((maxSpeed / 56) * 100)),
        torque: Math.min(100, Math.round((torque / 17500) * 100)),
        suspension: Math.min(100, Math.round((suspensionRest * suspensionDamping / 1900) * 100)),
        grip: Math.min(100, Math.round((grip / 2.6) * 100)),
        fuel: Math.min(100, Math.round((fuelMax / 340) * 100)),
        stability: Math.min(100, Math.round((downforce / 7.5) * 100))
      }
    };
  }

  HCR.Vehicles = {
    MAX_UPGRADE_LEVEL,
    UPGRADE_DEFS,
    CATALOG: VEHICLE_CATALOG,
    getById: getVehicleById,
    getUpgradeCost,
    getComputedStats
  };
})(window);
