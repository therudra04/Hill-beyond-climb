/** One rigid chassis plus two independent wheels joined by spring-damper suspension. */
class Vehicle {
    constructor(terrain, x = 120) {
        const C = CONFIG,
            y = terrain.height(x) - 45;
        this.terrain = terrain;
        this.body = { x, y, vx: 0, vy: 0, angle: 0, spin: 0 };
        this.wheels = [-1, 1].map((side) => ({
            offset: (side * C.wheelBase) / 2,
            x: x + (side * C.wheelBase) / 2,
            y: y + C.anchorY + C.restLength,
            vx: 0,
            vy: 0,
            roll: 0,
            rollSpeed: 0,
            grounded: false,
            end: side < 0 ? "rear" : "front",
            suspension: side < 0 ? C.rearSuspension : C.frontSuspension,
        }));
        this.touching = false;
        this.pitch = 0;
        this.frontHit = 0;
        this.frontClear = 0;
        this.hitCooldown = 0;
        this.driver = new Driver();
        this.crashed = false;
        this.impact = 0;
    }

    get grounded() {
        return this.touching || this.wheels.some((w) => w.grounded);
    }

    toWorld(lx, ly) {
        const { x, y, angle } = this.body,
            c = Math.cos(angle),
            s = Math.sin(angle);
        return { x: x + lx * c - ly * s, y: y + lx * s + ly * c };
    }

    contact(x, y) {
        const m = this.terrain.slope(x),
            len = Math.hypot(m, 1);
        return {
            nx: m / len,
            ny: -1 / len,
            distance: (this.terrain.height(x) - y) / len,
        };
    }

    update(dt, input) {
        const C = CONFIG,
            b = this.body;
        let fx = 0,
            fy = 0,
            torque = 0;
        const airborne = !this.grounded;
        this.landing = 0;
        this.frontHit = 0;
        this.hitCooldown -= dt;
        const gravity = C.gravity * (airborne ? C.airGravity : 1); // extra hang time for stunts
        // Tilt relative to the ground: positive is nose down, so hills do not count as wheelies.
        const lean = b.angle - Math.atan(this.terrain.slope(b.x));
        const tilt = Math.atan2(Math.sin(lean), Math.cos(lean));
        const room = (amount, limit) =>
            Math.max(0, Math.min(1, 1 - amount / limit));
        const power = 0.6 + 0.4 * room(-tilt - C.maxWheelieTilt, 0.25);
        const axisX = -Math.sin(b.angle),
            axisY = Math.cos(b.angle);

        for (const w of this.wheels) {
            const anchor = this.toWorld(w.offset, C.anchorY);
            const rx = w.x - b.x,
                ry = w.y - b.y;
            const dx = w.x - anchor.x,
                dy = w.y - anchor.y;
            const rvx = w.vx - (b.vx - b.spin * ry),
                rvy = w.vy - (b.vy + b.spin * rx);
            const along = dx * axisX + dy * axisY,
                side = dx * axisY - dy * axisX;
            const spring =
                w.suspension.stiffness * (along - C.restLength) +
                w.suspension.damping * (rvx * axisX + rvy * axisY);
            const lateral =
                C.lateralStiffness * side +
                C.lateralDamping * (rvx * axisY - rvy * axisX);
            let wx = -spring * axisX - lateral * axisY;
            let wy = -spring * axisY + lateral * axisX;
            fx -= wx;
            fy -= wy;
            torque -= rx * wy - ry * wx;
            wy += C.wheelMass * gravity;

            const hit = this.contact(w.x, w.y);
            const depth = C.wheelRadius - hit.distance;
            w.grounded = depth > -0.5;
            if (w.grounded) {
                const tx = -hit.ny,
                    ty = hit.nx;
                const speed = w.vx * tx + w.vy * ty;
                let drive = -speed * C.rollingDrag;
                if (input.gas)
                    drive +=
                        C.engineForce[w.end] *
                        power *
                        Math.max(0, 1 - speed / C.maxSpeed);
                if (input.brake) {
                    drive -=
                        speed > 10
                            ? C.brakeForce[w.end]
                            : C.reverseForce *
                              Math.max(0, 1 + speed / C.reverseSpeed);
                }
                const grip =
                    C.friction *
                    (Math.max(0, spring) + C.wheelMass * C.gravity);
                drive = Math.max(-grip, Math.min(grip, drive));
                wx += drive * tx;
                wy += drive * ty;
                w.rollSpeed = speed / C.wheelRadius;
            } else if (input.gas || input.brake) {
                w.rollSpeed = input.gas ? 30 : -10;
            }

            // Time the front wheel has been off the ground, so rolling contact never counts.
            const wasClear =
                w.end === "front" && this.frontClear >= C.impactClearTime;
            if (w.end === "front")
                this.frontClear = depth > 0 ? 0 : this.frontClear + dt;
            w.vx += (wx / C.wheelMass) * dt;
            w.vy += (wy / C.wheelMass) * dt;
            if (depth > 0) {
                w.x += hit.nx * depth;
                w.y += hit.ny * depth;
                const into = w.vx * hit.nx + w.vy * hit.ny;
                if (into < 0) {
                    if (
                        wasClear &&
                        -into > C.impactSpeed &&
                        this.hitCooldown <= 0
                    ) {
                        this.frontHit = -into;
                        this.hitCooldown = C.impactCooldown;
                        b.spin -= Math.min(600, -into) * C.impactKick; // the nose bounces up
                    }
                    this.impact = Math.max(this.impact, -into);
                    this.landing = Math.max(this.landing, -into);
                    w.vx -= into * hit.nx;
                    w.vy -= into * hit.ny;
                }
            }
        }

        // Controls build up gradually. Positive pitch tips the nose down.
        const braking = input.brake && (airborne || b.vx > 40);
        const target = (braking ? 1 : 0) - (input.gas ? 1 : 0);
        const response = airborne ? C.airResponse : C.pitchResponse;
        this.pitch += (target - this.pitch) * Math.min(1, response * dt);
        if (airborne) {
            // Stunt assist: a little extra torque when steering against the current spin.
            const boost = this.pitch * b.spin < 0 ? C.counterBoost : 1;
            b.spin += this.pitch * C.airTorque * boost * dt;
        } else {
            const assist =
                this.pitch > 0
                    ? C.brakePitch * room(tilt - C.maxStoppieTilt + 0.25, 0.25)
                    : C.gasPitch * room(-tilt - C.maxWheelieTilt + 0.25, 0.25);
            b.spin += ((this.pitch * assist) / C.inertia) * dt;
        }
        fy += C.chassisMass * gravity;
        b.vx += (fx / C.chassisMass) * dt;
        b.vy += (fy / C.chassisMass) * dt;
        b.spin += (torque / C.inertia) * dt;
        b.spin *= 1 - C.angularDamping * dt;
        b.spin = Math.max(-C.maxSpin, Math.min(C.maxSpin, b.spin));

        this.collideChassis();
        this.driver.update(dt, b, this.landing);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.spin * dt;
        for (const w of this.wheels) {
            w.x += w.vx * dt;
            w.y += w.vy * dt;
            w.roll += w.rollSpeed * dt;
        }

        const pose = this.driver.pose(),
            head = this.toWorld(pose.x, pose.y);
        if (
            this.contact(head.x, head.y).distance <
            C.headRadius - C.headTolerance
        )
            this.crashed = true;
    }

    collideChassis() {
        const C = CONFIG,
            b = this.body;
        this.touching = false;
        for (const [lx, ly] of C.hull) {
            const p = this.toWorld(lx, ly),
                hit = this.contact(p.x, p.y);
            if (hit.distance >= 0) continue;
            this.touching = true;
            const rx = p.x - b.x,
                ry = p.y - b.y;
            const vn =
                (b.vx - b.spin * ry) * hit.nx + (b.vy + b.spin * rx) * hit.ny;
            if (vn < 0) {
                const arm = rx * hit.ny - ry * hit.nx;
                const impulse =
                    -vn / (1 / C.chassisMass + (arm * arm) / C.inertia);
                b.vx += (impulse * hit.nx) / C.chassisMass;
                b.vy += (impulse * hit.ny) / C.chassisMass;
                b.spin += (arm * impulse) / C.inertia;
            }
            b.x -= hit.nx * hit.distance * 0.2;
            b.y -= hit.ny * hit.distance * 0.2;
        }
    }
}

/** Counts flips from accumulated rotation, and rewards them only after a safe landing. */
class StuntTracker {
    constructor() {
        this.reset();
    }
    reset() {
        this.rotation = 0;
        this.airTime = 0;
        this.landTime = 0;
        this.peak = 0;
        this.clean = false;
        this.previous = null;
    }

    update(dt, vehicle) {
        const angle = vehicle.body.angle;
        if (!vehicle.grounded) {
            if (this.previous !== null) this.rotation += angle - this.previous;
            this.airTime += dt;
            const { x, y } = vehicle.body;
            this.peak = Math.max(this.peak, vehicle.terrain.height(x) - y);
            this.landTime = 0;
        } else {
            if (this.landTime === 0 && this.airTime > 0) {
                const lean =
                    angle - Math.atan(vehicle.terrain.slope(vehicle.body.x));
                this.clean =
                    !vehicle.touching &&
                    Math.abs(Math.atan2(Math.sin(lean), Math.cos(lean))) <
                        CONFIG.perfectTilt;
            }
            if (vehicle.touching) this.clean = false;
            this.landTime += dt;
        }
        this.previous = angle;
        if (this.landTime < 0.2 || vehicle.crashed) return null;
        const result = {
            flips: Math.floor(
                (Math.abs(this.rotation) + CONFIG.flipTolerance) /
                    (Math.PI * 2),
            ),
            type: this.rotation < 0 ? "backflip" : "frontflip",
            bigJump:
                this.airTime >= CONFIG.bigJumpTime ||
                this.peak >= CONFIG.highJumpHeight,
            perfect: this.clean && this.airTime >= CONFIG.perfectAirTime,
        };
        this.reset();
        return result;
    }
}
