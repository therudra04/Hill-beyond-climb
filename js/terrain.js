/** Deterministic hills and bridges. height() is what you drive on; land() is the soil. Y grows downward. */
class Terrain {
    constructor(seed) {
        let s = seed;
        const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const between = (min, max) => min + random() * (max - min);
        const wave = (height, length) => ({
            height: between(...height),
            length: between(...length),
            phase: between(0, 6.28),
        });
        for (let i = 0; i < 5; i++) random(); // early values are too similar across seeds
        this.seed = seed;
        this.waves = [
            wave([80, 105], [320, 400]),
            wave([28, 42], [140, 180]),
            wave([5, 9], [70, 90]),
            wave([70, 110], [1000, 1400]),
        ];
        this.kicker = {
            height: between(30, 45),
            width: between(90, 110),
            gap: between(1100, 1600),
            shift: between(0, 1000),
        };
    }

    hills(x) {
        const t = Math.min(1, Math.max(0, (x - 250) / 700));
        const level = 0.6 + 0.4 * Math.min(1, x / CONFIG.difficultyDistance);
        let sum = 0;
        for (const { height, length, phase } of this.waves)
            sum += height * Math.sin(x / length + phase);
        const { height, width, gap, shift } = this.kicker;
        sum +=
            height *
            Math.exp(-(((((x + shift) % gap) - gap / 2) / width) ** 2));
        return 400 - t * t * (3 - 2 * t) * level * sum;
    }

    /** Repeatable random number for bridge i of this track. */
    noise(i, salt) {
        const n =
            Math.sin((this.seed % 10007) + i * 127.1 + salt * 311.7) *
            43758.5453;
        return n - Math.floor(n);
    }

    /** Bridge number i, or null. Styles: 0 plank, 1 suspended, 2 arched. */
    bridge(i) {
        if (i < 0) return null;
        const start = i * CONFIG.bridgeSpacing + 1200 + this.noise(i, 1) * 1000;
        const style = Math.floor(this.noise(i, 2) * 3);
        const length = 340 + this.noise(i, 3) * 160 + Math.min(i, 4) * 20;
        return { start, end: start + length, style, sag: [12, 34, -26][style] };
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
