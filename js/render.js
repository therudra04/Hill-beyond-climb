/** Draws the world. All artwork is original canvas drawing. */
class Renderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
    }

    resize() {
        const { canvas } = this,
            ratio = window.devicePixelRatio || 1;
        canvas.width = canvas.clientWidth * ratio;
        canvas.height = canvas.clientHeight * ratio;
        this.scale = Math.min(canvas.width / 800, canvas.height / 520);
        this.width = canvas.width / this.scale;
        this.height = canvas.height / this.scale;
    }

    circle(x, y, r, fill) {
        const c = this.ctx;
        c.fillStyle = fill;
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
    }

    shape(points, fill) {
        const c = this.ctx;
        c.fillStyle = fill;
        c.beginPath();
        points.forEach(([x, y]) => c.lineTo(x, y));
        c.fill();
    }

    draw(state) {
        const c = this.ctx,
            { camera, terrain, vehicle, pickups, dust, shake } = state;
        c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
        this.scenery(camera);
        c.translate(
            -camera.x + Math.random() * shake,
            -camera.y + Math.random() * shake,
        );
        this.ground(terrain, camera);
        this.bridges(terrain, camera);
        c.textAlign = "center";
        for (const p of pickups) {
            c.shadowColor = "#fff3a0";
            c.shadowBlur = 10;
            if (p.fuel) {
                c.fillStyle = "#d62828";
                c.fillRect(p.x - 12, p.y - 15, 24, 30);
                c.fillStyle = "#fff";
                c.fillText("FUEL", p.x, p.y + 4);
            } else {
                this.circle(p.x, p.y, 11, "#d98e04");
                this.circle(p.x, p.y, 8, "#ffd23f");
            }
            c.shadowBlur = 0;
        }
        for (const d of dust) this.circle(d.x, d.y, 8 * d.life, "#c9a87c");
        this.jeep(vehicle);
    }

    gradient(top, bottom, from, to) {
        const g = this.ctx.createLinearGradient(0, top, 0, bottom);
        g.addColorStop(0, from);
        g.addColorStop(1, to);
        return g;
    }

    scenery(camera) {
        const c = this.ctx,
            w = this.width,
            h = this.height;
        c.fillStyle = this.gradient(0, h, "#4fb4ee", "#e4f8ff");
        c.fillRect(0, 0, w, h);
        this.circle(w * 0.82, 90, 60, "#fff7c233");
        this.circle(w * 0.82, 90, 32, "#fff3a0");
        for (const [depth, base, rise, color] of [
            [0.1, 0.62, 110, "#9cc3dc"],
            [0.25, 0.74, 80, "#6fa6a8"],
        ]) {
            const points = [[0, h]];
            for (let x = 0; x <= w + 20; x += 20) {
                const u = x + camera.x * depth;
                points.push([
                    x,
                    h * base -
                        rise *
                            Math.abs(
                                Math.sin(u / 190) + 0.4 * Math.sin(u / 67),
                            ),
                ]);
            }
            this.shape([...points, [w + 20, h]], color);
        }
        for (let i = -1; i < w / 400 + 1; i++) {
            const x = i * 400 - ((camera.x * 0.15) % 400) + 150;
            for (const [dx, r] of [
                [0, 24],
                [30, 34],
                [64, 22],
            ])
                this.circle(x + dx, 110, r, "#ffffffbb");
        }
    }

    ground(terrain, camera) {
        const c = this.ctx,
            points = [],
            bottom = camera.y + this.height + 40;
        const first = Math.floor(camera.x / 8) * 8 - 16;
        for (let x = first; x < camera.x + this.width + 30; x += 8)
            points.push([x, terrain.land(x)]);
        this.shape(
            [...points, [points.at(-1)[0], bottom], [first, bottom]],
            this.gradient(camera.y + 200, bottom, "#a06a38", "#4a2c17"),
        );
        c.lineJoin = "round";
        for (const [width, offset, color] of [
            [20, 9, "#2f7d32"],
            [10, 4, "#6fcf3f"],
        ]) {
            c.strokeStyle = color;
            c.lineWidth = width;
            c.beginPath();
            points.forEach(([x, y]) => c.lineTo(x, y + offset));
            c.stroke();
        }
        for (
            let i = Math.floor(first / 37);
            i * 37 < camera.x + this.width;
            i++
        ) {
            const x = i * 37,
                noise = Math.abs(Math.sin(i * 91.7)),
                y = terrain.land(x);
            this.circle(x, y + 40 + noise * 160, 3 + noise * 7, "#6b4424");
            if (terrain.bridgeAt(x)) continue;
            this.shape(
                [
                    [x - 5, y + 2],
                    [x - 2, y - 6 - noise * 8],
                    [x, y],
                    [x + 4, y - 5 - noise * 6],
                    [x + 6, y + 2],
                ],
                "#3e9b35",
            );
            if (i % 11 === 0) this.circle(x + 8, y - 4, 6, "#8d949b");
            if (i % 7 === 0) this.circle(x - 8, y - 8, 3, "#ff6b8a");
        }
    }

    bridges(terrain, camera) {
        const c = this.ctx,
            n = Math.floor(camera.x / CONFIG.bridgeSpacing);
        for (const bridge of [n - 1, n, n + 1]
            .map((i) => terrain.bridge(i))
            .filter(Boolean)) {
            const { start, end, style } = bridge;
            const water =
                Math.max(terrain.height(start), terrain.height(end)) + 170;
            c.fillStyle = "#2b8fd6cc";
            c.fillRect(
                start + 45,
                water,
                end - start - 90,
                camera.y + this.height - water + 40,
            );
            for (let x = start; x < end; x += 24) {
                const y = terrain.height(x),
                    next = terrain.height(Math.min(end, x + 24));
                c.strokeStyle = "#5a3b1c";
                c.lineWidth = 2;
                if (style === 1) {
                    c.beginPath();
                    c.moveTo(x, y);
                    c.lineTo(x, y - 30);
                    c.lineTo(x + 24, next - 30);
                    c.stroke();
                }
                if (style === 2) {
                    c.beginPath();
                    c.moveTo(x, y);
                    c.lineTo(x, water + 20);
                    c.stroke();
                }
                c.strokeStyle = x % 48 < 24 ? "#b97a3c" : "#9c6330";
                c.lineWidth = 10;
                c.beginPath();
                c.moveTo(x, y + 5);
                c.lineTo(Math.min(end, x + 22), next + 5);
                c.stroke();
            }
        }
    }

    jeep(vehicle) {
        const c = this.ctx,
            r = CONFIG.wheelRadius;
        for (const w of vehicle.wheels) {
            const a = vehicle.toWorld(w.offset, -2);
            c.strokeStyle = "#555";
            c.lineWidth = 5;
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(w.x, w.y);
            c.stroke();
        }
        c.save();
        c.translate(vehicle.body.x, vehicle.body.y);
        c.rotate(vehicle.body.angle);
        const driver = vehicle.driver;
        c.fillStyle = "#1f2933";
        c.fillRect(-32, -46, 5, 36);
        c.save();
        c.translate(-6, -12);
        c.rotate(driver.lean);
        c.fillStyle = "#2f6fb0";
        c.fillRect(-7, -15, 13, 17);
        c.restore();
        this.shape(
            [
                [-46, 8],
                [-46, -12],
                [8, -12],
                [14, -8],
                [44, -6],
                [48, 8],
            ],
            "#e32636",
        );
        c.fillStyle = "#1f2933";
        this.shape(
            [
                [10, -10],
                [2, -34],
                [6, -35],
                [15, -10],
            ],
            "#1f2933",
        );
        this.circle(43, -1, 4, "#fff3a0");
        this.head(driver);
        c.restore();
        for (const w of vehicle.wheels) {
            this.circle(w.x, w.y, r, "#161616");
            this.circle(w.x, w.y, r * 0.5, "#cfd6de");
            this.circle(
                w.x + Math.cos(w.roll) * 5,
                w.y + Math.sin(w.roll) * 5,
                2.5,
                "#333",
            );
        }
        if (driver.fold) this.stars(vehicle);
    }

    head(driver) {
        const c = this.ctx,
            { px, py, x, y } = driver.pose();
        c.strokeStyle = "#e0a678";
        c.lineWidth = 5;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(x, y);
        c.stroke();
        c.save();
        c.translate(x, y);
        c.rotate(driver.tilt);
        c.scale(1 + driver.squash, 1 - driver.squash);
        this.circle(0, 0, CONFIG.headRadius, "#f2b98a");
        this.circle(-1, -5, 7, "#5b3a1e");
        if (driver.fold) {
            c.strokeStyle = "#111";
            c.lineWidth = 1.5;
            c.beginPath();
            c.moveTo(2, -2);
            c.lineTo(6, 2);
            c.moveTo(6, -2);
            c.lineTo(2, 2);
            c.stroke();
            this.circle(3, 5, 2, "#7a2e2e");
        } else {
            this.circle(4, 0, 2, "#111");
        }
        c.restore();
    }

    /** Dizzy stars circling above a crashed driver. */
    stars(vehicle) {
        const c = this.ctx,
            pose = vehicle.driver.pose(),
            head = vehicle.toWorld(pose.x, pose.y);
        c.fillStyle = "#ffd23f";
        c.font = "bold 16px sans-serif";
        for (let i = 0; i < 3; i++) {
            const a = vehicle.driver.crashTime * 6 + (i * Math.PI * 2) / 3;
            c.fillText(
                "\u2605",
                head.x + Math.cos(a) * 20,
                head.y - 22 + Math.sin(a) * 6,
            );
        }
    }
}
