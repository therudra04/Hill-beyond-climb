/** The driver's neck and head: damped springs in driving, an exaggerated cartoon fold on a crash. */
class Driver {
    constructor() {
        Object.assign(this, {
            tilt: 0,
            tiltSpeed: 0,
            bob: 0,
            bobSpeed: 0,
            lean: 0,
            stretch: 0,
            push: 0,
            lastVx: 0,
            lastVy: 0,
            fold: 0,
            crashTime: 0,
        });
    }

    /** Head centre and neck pivot in the jeep's own coordinates. */
    pose() {
        const px = -6 + 14 * Math.sin(this.lean),
            py = -12 - 14 * Math.cos(this.lean);
        const length = 8 + this.stretch;
        return {
            px,
            py,
            x: px + length * Math.sin(this.tilt),
            y: py - length * Math.cos(this.tilt) + this.bob,
        };
    }

    update(dt, body, impact) {
        const ax = (body.vx - this.lastVx) / dt,
            ay = (body.vy - this.lastVy) / dt;
        this.lastVx = body.vx;
        this.lastVy = body.vy;
        const forward = ax * Math.cos(body.angle) + ay * Math.sin(body.angle);
        this.push += (forward - this.push) * Math.min(1, 12 * dt);
        // Speeding up tips the head back, braking tips it forward, spinning makes it trail.
        const target = Math.max(
            -0.4,
            Math.min(0.4, -this.push * 0.0006 - body.spin * 0.025),
        );
        this.spring(dt, target, 180, 15);
        if (impact > 120) this.bobSpeed = Math.max(this.bobSpeed, impact * 0.2);
        this.bobSpeed += (-260 * this.bob - 15 * this.bobSpeed) * dt;
        this.bob = Math.max(-3, Math.min(4, this.bob + this.bobSpeed * dt));
    }

    spring(dt, target, stiffness, damping) {
        this.tiltSpeed +=
            (stiffness * (target - this.tilt) - damping * this.tiltSpeed) * dt;
        this.tilt += this.tiltSpeed * dt;
    }

    crash(direction) {
        this.fold = direction * 1.9;
        this.tiltSpeed = direction * 22;
        this.bob = 0;
        this.crashTime = 0;
    }

    animate(dt) {
        this.crashTime += dt;
        this.spring(dt, this.fold, 160, 7);
        this.lean += (this.fold * 0.3 - this.lean) * Math.min(1, 10 * dt);
        this.stretch =
            7 *
                Math.abs(Math.sin(this.crashTime * 14)) *
                Math.exp(-3 * this.crashTime) +
            2;
    }

    /** Squash amount for the impact wobble, fading out quickly. */
    get squash() {
        return this.fold
            ? 0.4 *
                  Math.cos(this.crashTime * 22) *
                  Math.exp(-4 * this.crashTime)
            : 0;
    }
}
