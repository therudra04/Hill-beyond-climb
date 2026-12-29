/** Deterministic hills and bridges. height() is what you drive on; land() is the soil. Y grows downward. */
class Terrain {
    constructor(seed) {
        let s = seed;
        const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
        this.phases = [random(), random(), random()].map(
            (r) => r * Math.PI * 2,
        );
    }

    hills(x) {
        const t = Math.min(1, Math.max(0, (x - 250) / 700));
        const level = 0.6 + 0.4 * Math.min(1, x / CONFIG.difficultyDistance);
        const [a, b, c] = this.phases;
        const rolling =
            100 * Math.sin(x / 330 + a) +
            42 * Math.sin(x / 145 + b) +
            9 * Math.sin(x / 70 + c);
        const valleys = 110 * Math.sin(x / 1100);
        const kicker = 45 * Math.exp(-((((x % 1300) - 900) / 90) ** 2));
        return 400 - t * t * (3 - 2 * t) * level * (rolling + valleys + kicker);
    }

    /** Bridge number i, or null. Styles: 0 plank, 1 suspended, 2 arched. */
    bridge(i) {
        if (i < 0) return null;
        const start = i * CONFIG.bridgeSpacing + CONFIG.bridgeStart;
        const style = i % 3;
        return {
            start,
            end: start + 360 + Math.min(i, 4) * 70,
            style,
            sag: [12, 34, -26][style],
        };
    }

    bridgeAt(x) {
        const bridge = this.bridge(Math.floor(x / CONFIG.bridgeSpacing));
        return bridge && x >= bridge.start && x <= bridge.end ? bridge : null;
    }

    height(x) {
        const bridge = this.bridgeAt(x);
        if (!bridge) return this.hills(x);
        const { start, end, sag } = bridge;
        const t = (x - start) / (end - start);
        const from = this.hills(start),
            to = this.hills(end);
        return from + (to - from) * t + sag * Math.sin(Math.PI * t);
    }

    land(x) {
        const bridge = this.bridgeAt(x);
        if (!bridge) return this.hills(x);
        const edge = Math.min(x - bridge.start, bridge.end - x);
        return this.height(x) + Math.min(320, edge * 5);
    }

    slope(x) {
        return (this.height(x + 1) - this.height(x - 1)) / 2;
    }
}
