/**
 * 3D Vehicle Mesh Builder & Animator (Chassis, Suspension Struts, Independent Wheels, Driver)
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  function createWheelGroup(radius, width, accentColor) {
    const g = new THREE.Group();
    const tireTex = HCR.Textures.getTireTexture();

    const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
    tireGeo.rotateX(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({
      map: tireTex,
      roughness: 0.85,
      metalness: 0.1
    });
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    g.add(tire);

    // Metallic Rim
    const rimRadius = radius * 0.56;
    const rimGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width + 0.04, 16);
    rimGeo.rotateX(Math.PI / 2);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.3,
      metalness: 0.78
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    g.add(rim);

    // Visible spokes so wheel rotation is super clear!
    const spokeMat = new THREE.MeshStandardMaterial({ color: accentColor || 0xfacc15, metalness: 0.5 });
    for (let i = 0; i < 3; i++) {
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(rimRadius * 1.82, radius * 0.12, width + 0.06),
        spokeMat
      );
      spoke.rotation.z = (i * Math.PI) / 3;
      g.add(spoke);
    }

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 })
    );
    hub.rotation.x = Math.PI / 2;
    g.add(hub);

    return g;
  }

  function createDriverGroup(accentColor) {
    const driver = new THREE.Group();

    // Torso
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.54, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
    );
    torso.position.set(0, 0.34, 0);
    torso.rotation.z = -0.15;
    torso.castShadow = true;
    driver.add(torso);

    // Racing stripes on suit
    const vest = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.25, 0.46),
      new THREE.MeshStandardMaterial({ color: accentColor || 0xfacc15, roughness: 0.6 })
    );
    vest.position.set(0, 0.36, 0);
    vest.rotation.z = -0.15;
    driver.add(vest);

    // Arms reaching toward wheel
    const armGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.5, 8);
    armGeo.rotateZ(Math.PI / 2 - 0.3);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x334155 });
    [-0.24, 0.24].forEach((zPos) => {
      const arm = new THREE.Mesh(armGeo, armMat);
      arm.position.set(0.26, 0.46, zPos);
      driver.add(arm);
    });

    // Head + Helmet group (bobs dynamically!)
    const headGroup = new THREE.Group();
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 16, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 })
    );
    helmet.castShadow = true;
    headGroup.add(helmet);

    // Helmet stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.14, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xef4444 })
    );
    stripe.position.set(-0.02, 0.16, 0);
    headGroup.add(stripe);

    // Tinted visor
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.14, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.1, metalness: 0.85 })
    );
    visor.position.set(0.16, 0.02, 0);
    headGroup.add(visor);

    driver.add(headGroup);
    return { driver, headGroup };
  }

  class VehicleModel {
    constructor(vehicleDef, upgrades) {
      this.def = vehicleDef;
      this.upgrades = upgrades || {};
      this.stats = HCR.Vehicles.getComputedStats(vehicleDef.id, this.upgrades);
      this.root = new THREE.Group();
      this.chassisGroup = new THREE.Group();
      this.root.add(this.chassisGroup);

      this._buildChassis();
      this._buildWheelsAndStruts();
      this._buildDriver();
    }

    _buildChassis() {
      const b = this.def.base;
      const bodyColor = new THREE.Color(this.def.color);
      const accentColor = new THREE.Color(this.def.accentColor);
      const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.35 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.4 });
      const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.85 });
      const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4, metalness: 0.3 });

      const w = b.chassisWidth;
      const h = b.chassisHeight;

      // Main lower frame
      const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.65, 1.48), bodyMat);
      lowerBody.position.y = -0.05;
      lowerBody.castShadow = true;
      this.chassisGroup.add(lowerBody);

      // Style-specific upper body & silhouette
      if (this.def.bodyStyle === 'buggy' || this.def.bodyStyle === 'dune') {
        // Sloped hood + open tubular roll-cage
        const hood = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, h * 0.42, 1.25), accentMat);
        hood.position.set(w * 0.28, 0.14, 0);
        hood.rotation.z = -0.18;
        hood.castShadow = true;
        this.chassisGroup.add(hood);

        // Roll cage pillars
        [-0.58, 0.58].forEach((z) => {
          const barTop = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, w * 0.58, 8), darkMat);
          barTop.rotation.z = Math.PI / 2;
          barTop.position.set(-0.08, 0.78, z);
          this.chassisGroup.add(barTop);

          const postBack = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 8), darkMat);
          postBack.position.set(-0.72, 0.38, z);
          postBack.rotation.z = -0.35;
          this.chassisGroup.add(postBack);

          const postFront = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.88, 8), darkMat);
          postFront.position.set(0.55, 0.4, z);
          postFront.rotation.z = 0.42;
          this.chassisGroup.add(postFront);
        });
      } else if (this.def.bodyStyle === 'jeep' || this.def.bodyStyle === 'monster') {
        // Tall SUV / Truck cab + cargo bed
        const cab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, h * 0.72, 1.42), bodyMat);
        cab.position.set(-0.15, h * 0.55, 0);
        cab.castShadow = true;
        this.chassisGroup.add(cab);

        const windshield = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, h * 0.48, 1.26),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.7 })
        );
        windshield.position.set(w * 0.09, h * 0.58, 0);
        windshield.rotation.z = 0.25;
        this.chassisGroup.add(windshield);

        // Bull-bar front bumper
        const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.35, 1.56), chromeMat);
        bumper.position.set(w * 0.52, -0.05, 0);
        this.chassisGroup.add(bumper);
      } else if (this.def.bodyStyle === 'supercar') {
        // Sleek aerodynamic wedge + rear GT wing
        const wedge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, h * 0.45, 1.44), bodyMat);
        wedge.position.set(0.28, 0.06, 0);
        wedge.rotation.z = -0.14;
        wedge.castShadow = true;
        this.chassisGroup.add(wedge);

        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 14, 10),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 })
        );
        canopy.scale.set(1.5, 0.58, 0.95);
        canopy.position.set(-0.08, 0.3, 0);
        this.chassisGroup.add(canopy);

        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 1.62), accentMat);
        wing.position.set(-w * 0.45, 0.55, 0);
        wing.rotation.z = 0.18;
        this.chassisGroup.add(wing);
      } else if (this.def.bodyStyle === 'rover') {
        // Sci-fi lunar hull + solar/antenna dish
        const hull = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, h * 0.52, 1.55), bodyMat);
        hull.position.y = 0.12;
        hull.castShadow = true;
        this.chassisGroup.add(hull);

        const radar = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.25, 12), accentMat);
        radar.position.set(-0.75, 0.68, 0);
        radar.rotation.z = -0.5;
        this.chassisGroup.add(radar);
      }

      // Rear exhaust pipe
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.45, 8), chromeMat);
      exhaust.rotation.z = Math.PI / 2 - 0.25;
      exhaust.position.set(-w * 0.52, -0.05, 0.45);
      this.chassisGroup.add(exhaust);

      // Front Headlight
      const headlight = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.18, 0.34),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      headlight.position.set(w * 0.51, 0.05, 0.42);
      this.chassisGroup.add(headlight);
      const headlight2 = headlight.clone();
      headlight2.position.z = -0.42;
      this.chassisGroup.add(headlight2);

      // Spoiler visual growth if downforce upgraded
      if ((this.upgrades.downforce || 0) >= 3 && this.def.bodyStyle !== 'supercar') {
        const miniWing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 1.38), accentMat);
        miniWing.position.set(-w * 0.44, 0.54, 0);
        miniWing.rotation.z = 0.15;
        this.chassisGroup.add(miniWing);
      }
    }

    _buildWheelsAndStruts() {
      const b = this.def.base;
      const tireUpgradeScale = 1 + (this.upgrades.tires || 0) * 0.012;
      const r = b.wheelRadius * tireUpgradeScale;
      const width = b.bodyStyle === 'monster' ? 0.62 : 0.44;
      const halfBase = b.wheelBase * 0.5;

      // 4 visual wheels (front-left, front-right, rear-left, rear-right)
      this.rearWheels = [];
      this.frontWheels = [];
      this.struts = [];

      const strutMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.6 });

      [-0.86, 0.86].forEach((zSide) => {
        const rw = createWheelGroup(r, width, this.def.accentColor);
        rw.position.set(-halfBase, -b.suspensionRest, zSide);
        this.root.add(rw);
        this.rearWheels.push(rw);

        const fw = createWheelGroup(r, width, this.def.accentColor);
        fw.position.set(halfBase, -b.suspensionRest, zSide);
        this.root.add(fw);
        this.frontWheels.push(fw);

        // Suspension strut visuals attached to chassisGroup
        const strutR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.7, 8), strutMat);
        strutR.position.set(-halfBase, -0.35, zSide * 0.72);
        this.chassisGroup.add(strutR);
        this.struts.push({ mesh: strutR, isRear: true });

        const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.7, 8), strutMat);
        strutF.position.set(halfBase, -0.35, zSide * 0.72);
        this.chassisGroup.add(strutF);
        this.struts.push({ mesh: strutF, isRear: false });
      });
    }

    _buildDriver() {
      const { driver, headGroup } = createDriverGroup(this.def.accentColor);
      driver.position.set(this.def.base.headOffsetX - 0.05, this.def.base.headOffsetY - 0.68, 0);
      this.chassisGroup.add(driver);
      this.driverGroup = driver;
      this.headGroup = headGroup;
      this.headGroup.position.set(0.05, 0.68, 0);
    }

    syncFromPhysics(phys) {
      // Position & tilt chassis
      this.chassisGroup.position.set(phys.x, phys.y, 0);
      this.chassisGroup.rotation.z = phys.angle;

      // Position & rotate wheels at real compressed hub locations
      this.rearWheels.forEach((w, idx) => {
        w.position.set(phys.rearWorldPos.x, phys.rearWorldPos.y, idx === 0 ? -0.86 : 0.86);
        w.rotation.z = phys.rearSpin;
      });
      this.frontWheels.forEach((w, idx) => {
        w.position.set(phys.frontWorldPos.x, phys.frontWorldPos.y, idx === 0 ? -0.86 : 0.86);
        w.rotation.z = phys.frontSpin;
      });

      // Animate strut compression
      this.struts.forEach((st) => {
        const comp = st.isRear ? phys.rearComp : phys.frontComp;
        const scaleY = Math.max(0.45, 1 - comp * 0.65);
        st.mesh.scale.y = scaleY;
      });

      // Animate driver head bobbing
      this.headGroup.position.set(0.05 + phys.headBobX, 0.68 + phys.headBobY, 0);
      this.headGroup.rotation.z = -phys.headBobX * 1.8;
    }

    parkForShowroom() {
      const b = this.def.base;
      const r = b.wheelRadius * (1 + (this.upgrades.tires || 0) * 0.012);
      const halfBase = b.wheelBase * 0.5;
      const chassisY = r + b.suspensionRest * 0.42;

      this.chassisGroup.position.set(0, chassisY, 0);
      this.chassisGroup.rotation.set(0, 0, 0);

      this.rearWheels.forEach((w, idx) => {
        w.position.set(-halfBase, r, idx === 0 ? -0.86 : 0.86);
      });
      this.frontWheels.forEach((w, idx) => {
        w.position.set(halfBase, r, idx === 0 ? -0.86 : 0.86);
      });
    }
  }

  HCR.VehicleModel = VehicleModel;
})(window);
