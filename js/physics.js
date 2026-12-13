/**
 * Custom 2D Rigid-Body + Dual-Wheel Spring-Damper Vehicle Physics Engine
 * Handles suspension, independent wheel spin, wheelies, mid-air flips, downforce, and driver head crash.
 */
(function (global) {
  'use strict';
  const HCR = (global.HCR = global.HCR || {});

  class VehiclePhysics {
    constructor(vehicleStats, mapConfig, terrain) {
      this.stats = vehicleStats;
      this.map = mapConfig;
      this.terrain = terrain;

      // Rigid body state
      this.x = 0;
      this.y = terrain.getHeight(0) + vehicleStats.wheelRadius + vehicleStats.suspensionRest + 0.35;
      this.vx = 0;
      this.vy = 0;
      this.angle = 0; // radians (+ = nose up, - = nose down)
      this.omega = 0; // angular velocity rad/s

      // Moment of inertia for chassis
      const w = vehicleStats.chassisWidth;
      const h = vehicleStats.chassisHeight;
      this.inertia = (vehicleStats.mass * (w * w + h * h)) / 6.2;

      // Suspension & wheel state
      this.rearComp = 0;
      this.frontComp = 0;
      this.rearGrounded = false;
      this.frontGrounded = false;
      this.rearSpin = 0;
      this.frontSpin = 0;
      this.rearAngularVel = 0;
      this.frontAngularVel = 0;
      this.rearWorldPos = { x: 0, y: 0 };
      this.frontWorldPos = { x: 0, y: 0 };

      // Driver head spring-damper animation + crash state
      this.headBobX = 0;
      this.headBobY = 0;
      this.headBobVx = 0;
      this.headBobVy = 0;
      this.crashed = false;
      this.crashReason = null;

      // Stunt & telemetry state
      this.airTime = 0;
      this.airAngleAccum = 0;
      this.wheelieTime = 0;
      this.elapsed = 0;
      this.maxLandingImpact = 0;
      this.wasAirborne = false;
      this.onStuntEvent = null;
      this.onLandEvent = null;
      this.onJumpEvent = null;

      // Turbo start perk
      const perks = HCR.Storage.get().shopPerks || {};
      this.turboTimer = perks.turboStart ? 3.2 : 0;
    }

    toWorld(lx, ly) {
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      return {
        x: this.x + lx * c - ly * s,
        y: this.y + lx * s + ly * c
      };
    }

    getHeadWorldPos() {
      const hx = this.stats.headOffsetX + this.headBobX;
      const hy = this.stats.headOffsetY + this.headBobY;
      return this.toWorld(hx, hy);
    }

    step(dt, input) {
      if (this.crashed) {
        // Let vehicle settle gently after crash
        this._stepPostCrash(dt);
        return;
      }

      // Run 2 substeps per frame for rock-solid stiff suspension stability
      const subSteps = 2;
      const h = dt / subSteps;
      for (let i = 0; i < subSteps; i++) {
        this._substep(h, input);
        if (this.crashed) break;
      }

      this.elapsed += dt;
      if (this.turboTimer > 0) this.turboTimer = Math.max(0, this.turboTimer - dt);
    }

    _substep(dt, input) {
      const s = this.stats;
      const m = s.mass;
      const g = this.map.gravity;
      const speed = Math.hypot(this.vx, this.vy);

      let Fx = 0;
      let Fy = m * g;
      let Torque = 0;

      // Downforce (aerodynamic vertical load proportional to speed^2)
      if (speed > 2) {
        const downForceMag = s.downforce * speed * speed * 0.48;
        Fy -= downForceMag;
      }

      // Air drag
      Fx -= 0.16 * this.vx * Math.abs(this.vx);
      Fy -= 0.08 * this.vy * Math.abs(this.vy);

      // Local downward vector in world coordinates
      const downX = Math.sin(this.angle);
      const downY = -Math.cos(this.angle);
      const halfBase = s.wheelBase * 0.5;
      const attachY = -s.chassisHeight * 0.34;
      const maxTravel = s.suspensionRest * 0.72;

      const wheels = [
        { side: -1, lx: -halfBase, isRear: true },
        { side: 1, lx: halfBase, isRear: false }
      ];

      let groundedCount = 0;
      let prevAirborne = !this.rearGrounded && !this.frontGrounded;

      wheels.forEach((w) => {
        const anchor = this.toWorld(w.lx, attachY);
        const fullHubX = anchor.x + downX * s.suspensionRest;
        const fullHubY = anchor.y + downY * s.suspensionRest;

        const groundY = this.terrain.getHeight(fullHubX);
        const n = this.terrain.getNormal(fullHubX);

        // Signed distance along terrain normal from ground surface to wheel center
        const distCenterToGround = (fullHubY - groundY) * n.ny;
        const penetration = s.wheelRadius - distCenterToGround;

        let comp = 0;
        let grounded = false;

        if (penetration > 0) {
          grounded = true;
          groundedCount++;
          comp = Math.min(maxTravel, penetration);

          // Actual compressed wheel hub world position
          const hubX = anchor.x + downX * (s.suspensionRest - comp);
          const hubY = anchor.y + downY * (s.suspensionRest - comp);
          if (w.isRear) this.rearWorldPos = { x: hubX, y: hubY };
          else this.frontWorldPos = { x: hubX, y: hubY };

          const rx = hubX - this.x;
          const ry = hubY - this.y;
          const vHubX = this.vx - this.omega * ry;
          const vHubY = this.vy + this.omega * rx;

          // Velocity along terrain normal
          const vNorm = vHubX * n.nx + vHubY * n.ny;

          // Spring + damper suspension force
          let fNormal = s.suspensionStiffness * comp - s.suspensionDamping * vNorm;
          if (penetration > maxTravel) {
            // Progressive bump-stop prevents chassis clipping through hills on hard jumps
            const excess = penetration - maxTravel;
            fNormal += excess * s.suspensionStiffness * 2.6 - Math.min(0, vNorm) * s.suspensionDamping * 1.4;
          }
          fNormal = Math.max(0, fNormal);

          const fnx = fNormal * n.nx;
          const fny = fNormal * n.ny;
          Fx += fnx;
          Fy += fny;
          Torque += rx * fny - ry * fnx;

          // Tangential ground speed
          const vTan = vHubX * n.tx + vHubY * n.ty;
          const mu = s.grip * this.map.frictionMult * 1.18;
          const maxTraction = mu * fNormal;

          let fDrive = 0;
          const driveShare = w.isRear ? (1 - s.awdRatio) : s.awdRatio;
          // If only 1 wheel is touching, give RWD rear wheel full torque or AWD wheel strong share
          const effectiveShare = groundedCount === 1 && w.isRear ? Math.max(0.75, driveShare) : driveShare;

          if (input.gas && !input.brake) {
            const turboMult = this.turboTimer > 0 ? 1.38 : 1.0;
            const speedFactor = Math.max(0.08, 1 - Math.max(0, vTan) / (s.maxSpeed * turboMult));
            fDrive = s.torque * effectiveShare * speedFactor * turboMult / s.wheelRadius;
          } else if (input.brake) {
            if (vTan > 0.7) {
              // Braking forward motion
              fDrive = -Math.min(maxTraction, s.torque * 0.95 / s.wheelRadius);
            } else {
              // Reverse gear
              const revFactor = Math.max(0.1, 1 - Math.max(0, -vTan) / (s.maxSpeed * 0.42));
              fDrive = -s.torque * 0.48 * effectiveShare * revFactor / s.wheelRadius;
            }
          }

          if (input.stabilize) {
            fDrive -= vTan * 220;
          }

          // Clamp tangential traction by tire grip limit
          const fTan = Math.max(-maxTraction, Math.min(maxTraction, fDrive)) - vTan * 18;
          const ftx = fTan * n.tx;
          const fty = fTan * n.ty;
          Fx += ftx;
          Fy += fty;
          // Low-CG lever arm for traction pitch so strong engines give controlled wheelies without instant flips;
          // higher 4WD distributes drive forward and reduces excessive rear wheelie pitch.
          const tractionLever = 0.38 * (1 - s.awdRatio * 0.55);
          Torque += rx * fty - (ry * tractionLever) * ftx;

          // Match wheel angular velocity to terrain speed (with slight wheelspin on gas)
          const targetWheelW = -vTan / s.wheelRadius + (input.gas ? -2.5 : 0);
          if (w.isRear) this.rearAngularVel += (targetWheelW - this.rearAngularVel) * Math.min(1, dt * 22);
          else this.frontAngularVel += (targetWheelW - this.frontAngularVel) * Math.min(1, dt * 22);
        } else {
          if (w.isRear) this.rearWorldPos = { x: fullHubX, y: fullHubY };
          else this.frontWorldPos = { x: fullHubX, y: fullHubY };

          // Free-spinning wheels in air respond to throttle/brake
          if (input.gas) {
            const targetW = -s.maxSpeed / s.wheelRadius * 1.1;
            if (w.isRear) this.rearAngularVel += (targetW - this.rearAngularVel) * dt * 8;
            else this.frontAngularVel += (targetW - this.frontAngularVel) * dt * 8;
          } else if (input.brake) {
            if (w.isRear) this.rearAngularVel *= Math.max(0, 1 - dt * 10);
            else this.frontAngularVel *= Math.max(0, 1 - dt * 10);
          } else {
            if (w.isRear) this.rearAngularVel *= Math.max(0, 1 - dt * 1.5);
            else this.frontAngularVel *= Math.max(0, 1 - dt * 1.5);
          }
        }

        if (w.isRear) {
          this.rearComp = comp;
          this.rearGrounded = grounded;
        } else {
          this.frontComp = comp;
          this.frontGrounded = grounded;
        }
      });

      // Airborne rotation & wheelie pitch control
      const isAirborne = !this.rearGrounded && !this.frontGrounded;
      if (isAirborne) {
        if (input.gas && !input.brake) {
          // Nose up -> Backflip rotation (+omega)
          Torque += s.airControl * this.inertia * 0.95;
        } else if (input.brake && !input.gas) {
          // Nose down -> Frontflip rotation (-omega)
          Torque -= s.airControl * this.inertia * 0.95;
        }
        if (input.stabilize) {
          // Air stabilizer gently levels car toward terrain slope
          const targetAngle = this.terrain.getNormal(this.x).angle;
          const diff = Math.atan2(Math.sin(targetAngle - this.angle), Math.cos(targetAngle - this.angle));
          Torque += diff * this.inertia * 14 - this.omega * this.inertia * 5;
        }
        // Mild aerodynamic angular damping
        Torque -= this.omega * this.inertia * 0.95;
      } else {
        // Subtle nose-down correction if holding brake during a wheelie
        if (!this.frontGrounded && input.brake) {
          Torque -= s.airControl * this.inertia * 0.55;
        }
        Torque -= this.omega * this.inertia * 2.4;
      }

      // Integrate chassis linear & angular motion
      const ax = Fx / m;
      const ay = Fy / m;
      const alpha = Torque / this.inertia;

      this.vx += ax * dt;
      this.vy += ay * dt;
      this.omega += alpha * dt;

      // Clamp extreme angular velocity for playability
      this.omega = Math.max(-11.5, Math.min(11.5, this.omega));

      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.angle += this.omega * dt;

      // Prevent reversing behind start wall (-13m)
      if (this.x < -12) {
        this.x = -12;
        if (this.vx < 0) this.vx = 0;
      }

      // Spin wheel visuals
      this.rearSpin += this.rearAngularVel * dt;
      this.frontSpin += this.frontAngularVel * dt;

      // Update springy driver head bobbing
      const headSpring = 110;
      const headDamp = 11;
      const targetBobX = Math.max(-0.14, Math.min(0.14, -ax * 0.005));
      const targetBobY = Math.max(-0.14, Math.min(0.14, -ay * 0.004));
      this.headBobVx += ((targetBobX - this.headBobX) * headSpring - this.headBobVx * headDamp) * dt;
      this.headBobVy += ((targetBobY - this.headBobY) * headSpring - this.headBobVy * headDamp) * dt;
      this.headBobX += this.headBobVx * dt;
      this.headBobY += this.headBobVy * dt;

      // Track jumps, landings, flips, and wheelies
      this._trackStunts(dt, prevAirborne, isAirborne);

      // Check Driver Head / Roof Terrain Impact (after 0.4s spawn grace)
      if (this.elapsed > 0.4) {
        this._checkHeadCrash();
      }
    }

    _trackStunts(dt, prevAirborne, isAirborne) {
      if (isAirborne) {
        if (!prevAirborne && this.vy > 2.5 && this.onJumpEvent) {
          this.onJumpEvent();
        }
        this.airTime += dt;
        this.airAngleAccum += this.omega * dt;
        this.wasAirborne = true;
      } else {
        if (this.wasAirborne) {
          // Landed!
          if (this.onLandEvent) {
            this.onLandEvent(Math.min(1, Math.abs(this.vy) / 16));
          }
          // Check flips (full ~315 deg+ rotation counts as flip!)
          const flips = Math.floor((Math.abs(this.airAngleAccum) + 0.7) / (Math.PI * 2));
          if (flips >= 1 && this.onStuntEvent) {
            const isBackflip = this.airAngleAccum > 0;
            this.onStuntEvent(isBackflip ? 'BACKFLIP' : 'FRONTFLIP', flips * 250, flips);
          }
          // Check Air Time bonus
          if (this.airTime >= 0.95 && this.onStuntEvent) {
            const airCoins = Math.round(this.airTime * 35);
            this.onStuntEvent('AIR TIME', airCoins, this.airTime);
          }
          this.airTime = 0;
          this.airAngleAccum = 0;
          this.wasAirborne = false;
        }
      }

      // Wheelie detection (rear grounded, front airborne, moving forward)
      if (this.rearGrounded && !this.frontGrounded && this.vx > 3.2) {
        this.wheelieTime += dt;
        if (this.wheelieTime >= 1.35) {
          if (this.onStuntEvent) {
            this.onStuntEvent('WHEELIE', 100, 1);
          }
          this.wheelieTime = 0;
        }
      } else {
        this.wheelieTime = Math.max(0, this.wheelieTime - dt * 2);
      }
    }

    _checkHeadCrash() {
      const head = this.getHeadWorldPos();
      const groundAtHead = this.terrain.getHeight(head.x);
      const headRadius = 0.24;

      // Normalized angle in [-PI, PI]
      const normAngle = Math.atan2(Math.sin(this.angle), Math.cos(this.angle));
      const upsideDownish = Math.abs(normAngle) > 1.32; // > ~75 degrees tilt

      if (head.y - headRadius <= groundAtHead && (upsideDownish || !this.rearGrounded && !this.frontGrounded)) {
        this.crashed = true;
        this.crashReason = 'head_crash';
        this.vx *= 0.25;
        this.vy = Math.max(0, this.vy * 0.2);
        this.omega *= 0.2;
      }
    }

    _stepPostCrash(dt) {
      this.vx *= Math.max(0, 1 - dt * 4);
      this.omega *= Math.max(0, 1 - dt * 5);
      const groundY = this.terrain.getHeight(this.x);
      if (this.y > groundY + 0.5) {
        this.vy += this.map.gravity * dt;
        this.y += this.vy * dt;
      } else {
        this.y = groundY + 0.5;
        this.vy = 0;
      }
      this.x += this.vx * dt;
      this.angle += this.omega * dt;
    }
  }

  HCR.Physics = VehiclePhysics;
})(window);
