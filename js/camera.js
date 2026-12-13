/**
 * Smooth Spring-Following 3D Side-View Camera with Dynamic Speed/Altitude Zoom & Impact Shake
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  class CameraController {
    constructor(camera) {
      this.camera = camera;
      this.camX = 0;
      this.camY = 4;
      this.camZ = 18;
      this.shakeMag = 0;
    }

    reset(x, y) {
      this.camX = x + 3.5;
      this.camY = y + 2.2;
      this.camZ = 17.5;
      this.shakeMag = 0;
      this.camera.position.set(this.camX, this.camY, this.camZ);
      this.camera.lookAt(x + 3.5, y + 0.6, 0);
    }

    addShake(amount) {
      const s = HCR.Storage.get().settings;
      if (!s.shake) return;
      this.shakeMag = Math.min(1.1, Math.max(this.shakeMag, amount));
    }

    update(dt, phys, terrain) {
      const speed = Math.hypot(phys.vx, phys.vy);
      const groundUnder = terrain.getHeight(phys.x);
      const altitude = Math.max(0, phys.y - groundUnder);

      // Look ahead proportional to forward velocity
      const lookAhead = Math.max(1.8, Math.min(8.5, 3.2 + phys.vx * 0.24));
      const targetX = phys.x + lookAhead;
      const targetY = phys.y + 1.9 + Math.min(2.5, altitude * 0.2);

      // Zoom out smoothly when going fast or high in the air
      const targetZ = 17.2 + Math.min(6.5, speed * 0.16) + Math.min(5.5, altitude * 0.45);

      const lerpX = 1 - Math.exp(-8.5 * dt);
      const lerpY = 1 - Math.exp(-6.5 * dt);
      const lerpZ = 1 - Math.exp(-3.8 * dt);

      this.camX += (targetX - this.camX) * lerpX;
      this.camY += (targetY - this.camY) * lerpY;
      this.camZ += (targetZ - this.camZ) * lerpZ;

      let sx = 0;
      let sy = 0;
      if (this.shakeMag > 0.01) {
        sx = (Math.random() - 0.5) * this.shakeMag;
        sy = (Math.random() - 0.5) * this.shakeMag;
        this.shakeMag *= Math.exp(-9 * dt);
      }

      this.camera.position.set(this.camX + sx, this.camY + sy, this.camZ);
      this.camera.lookAt(this.camX - 0.4, this.camY - 1.15, 0);
    }
  }

  HCR.CameraController = CameraController;
})(window);
