/** Synth sound effects. Spoken reactions are handled separately by VoiceManager. */
const SoundManager = (() => {
    const TUNES = {
        start: [200, 300, 450, 700],
        backflip: [400, 600, 500, 900],
        frontflip: [900, 500, 1000, 1200],
        crash: [300, 220, 160, 70],
        big_jump: [300, 500, 800, 1100],
        multi_flip: [500, 700, 900, 1100, 1300],
        hard_land: [150, 90],
    };
    let context,
        volume = 0.7,
        muted = false;

    function tone(frequency, delay, length, type = "square", level = 0.2) {
        if (muted || !context) return;
        const osc = context.createOscillator(),
            gain = context.createGain();
        const at = context.currentTime + delay;
        osc.type = type;
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(level * volume + 0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        osc.connect(gain).connect(context.destination);
        osc.start(at);
        osc.stop(at + length);
    }

    return {
        unlock() {
            context ??= new AudioContext();
            context.resume();
        },
        play(name) {
            TUNES[name].forEach((f, i) => tone(f, i * 0.11, 0.16));
        },
        engine(speed) {
            tone(45 + speed / 8, 0, 0.09, "sawtooth", 0.05);
        },
        coin() {
            tone(1300, 0, 0.1, "sine");
        },
        setVolume(value) {
            volume = value;
            VoiceManager.setVolume(value);
        },
        toggleMute() {
            muted = !muted;
            VoiceManager.setMuted(muted);
            return muted;
        },
        stop() {
            VoiceManager.stop();
        },
    };
})();
