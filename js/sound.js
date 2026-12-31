/**
 * Effects, engine and music. A file in CONFIG.effectsFolder or musicFolder wins;
 * otherwise a synth fallback plays. Events without a fallback stay silent until a file exists.
 */
const SoundManager = (() => {
    const FALLBACKS = {
        coin_collect: [1300, 1750],
        fuel_refill: [300, 420, 560, 760],
        acceleration: [220, 330],
        braking: [392, 294],
        jump: [350, 600],
        landing: [120, 70],
        collision: [90, 60],
        button: [600],
        multi_flip: [500, 700, 900, 1100],
    };
    // Fallback theme: four bars of eight steps (C, G, A minor, F). 0 is a rest.
    const MELODY = [
        659, 0, 784, 659, 523, 0, 587, 659, 587, 0, 494, 587, 784, 0, 587, 0,
        523, 0, 659, 880, 784, 0, 659, 523, 698, 0, 880, 698, 659, 587, 523, 0,
    ];
    const BASS = [
        [131, 196],
        [98, 147],
        [110, 165],
        [87, 131],
    ];
    const STEP = 0.21;
    const volumes = { effects: 0.7, music: 0.4 };
    const clips = {};
    let context,
        buses,
        motor,
        muted = false,
        note = 0,
        nextNote = 0;

    function load(path, onReady) {
        const audio = new Audio(path);
        audio.addEventListener("canplaythrough", () => onReady(audio), {
            once: true,
        });
    }
    for (const [name, file] of Object.entries(CONFIG.sounds)) {
        load(
            `${CONFIG.effectsFolder}/${file}`,
            (audio) => (clips[name] = audio),
        );
    }
    let track;
    load(`${CONFIG.musicFolder}/${CONFIG.music}`, (audio) => {
        audio.loop = true;
        track = audio;
    });

    function start(audio, level) {
        audio.volume = level;
        audio.play().catch(() => {});
    }

    function tone(bus, frequency, delay, length, type, level = 0.2) {
        const osc = context.createOscillator(),
            gain = context.createGain();
        const at = context.currentTime + delay;
        osc.type = type;
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(level, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + length);
        osc.connect(gain).connect(buses[bus]);
        osc.start(at);
        osc.stop(at + length);
    }

    function applyVolumes() {
        if (context) {
            for (const name in buses)
                buses[name].gain.value = muted ? 0 : volumes[name];
        }
        if (track) track.volume = volumes.music;
        for (const audio of Object.values(clips))
            audio.volume = volumes.effects;
    }

    /** Must be called from a click or key press, as browsers block audio until then. */
    function unlock() {
        if (!context) {
            context = new AudioContext();
            buses = {
                effects: context.createGain(),
                music: context.createGain(),
            };
            Object.values(buses).forEach((bus) =>
                bus.connect(context.destination),
            );
            applyVolumes();
        }
        context.resume();
    }

    function play(name) {
        if (muted) return;
        const audio = clips[name];
        if (audio) {
            audio.currentTime = 0;
            start(audio, volumes.effects);
        } else if (context) {
            // Pedals use a soft, quiet tone because they are pressed all the time.
            const pedal = name === "acceleration" || name === "braking";
            FALLBACKS[name]?.forEach((f, i) =>
                tone(
                    "effects",
                    f,
                    i * 0.07,
                    0.12,
                    pedal ? "sine" : "triangle",
                    pedal ? 0.08 : 0.2,
                ),
            );
        }
    }

    /** Continuous engine, pitched by speed. Pass null to silence it. */
    function engine(speed) {
        const off = speed === null || muted;
        const rate = off ? 0 : Math.min(1, speed / CONFIG.maxSpeed);
        const audio = clips.engine;
        if (audio) {
            if (off) return audio.pause();
            audio.loop = true;
            audio.playbackRate = 0.8 + rate;
            if (audio.paused) start(audio, volumes.effects * 0.5);
            return;
        }
        if (!context) return;
        motor ??= createMotor();
        const now = context.currentTime,
            pitch = 70 + rate * 110;
        // Glide toward each new value so revving never crackles.
        motor.oscillators.forEach(({ osc, ratio }) =>
            osc.frequency.setTargetAtTime(pitch * ratio, now, 0.12),
        );
        motor.filter.frequency.setTargetAtTime(350 + rate * 650, now, 0.12);
        motor.gain.gain.setTargetAtTime(
            off ? 0 : 0.07 + rate * 0.03,
            now,
            0.08,
        );
    }

    /** Soft layered tones through a low-pass filter, which removes the harsh buzz. */
    function createMotor() {
        const filter = context.createBiquadFilter(),
            gain = context.createGain();
        filter.type = "lowpass";
        gain.gain.value = 0;
        filter.connect(gain).connect(buses.effects);
        const oscillators = [
            ["triangle", 1],
            ["sine", 2.01],
            ["sine", 0.5],
        ].map(([type, ratio]) => {
            const osc = context.createOscillator();
            osc.type = type;
            osc.connect(filter);
            osc.start();
            return { osc, ratio };
        });
        return { oscillators, filter, gain };
    }

    /** Safe to call every frame: it only starts, pauses or rewinds when needed. */
    function music(state) {
        const playing = state === "play" && !muted;
        if (track) {
            if (playing && track.paused) start(track, volumes.music);
            if (!playing) track.pause();
            if (state === "stop") track.currentTime = 0;
        } else if (context && playing) {
            // Schedule slightly ahead so the beat stays steady between frames.
            if (nextNote < context.currentTime)
                nextNote = context.currentTime + 0.05;
            while (nextNote < context.currentTime + 0.15) {
                playStep(
                    note++ % MELODY.length,
                    nextNote - context.currentTime,
                );
                nextNote += STEP;
            }
        }
    }

    function playStep(step, delay) {
        const beat = step % 8;
        if (MELODY[step])
            tone("music", MELODY[step], delay, STEP * 1.6, "triangle", 0.22);
        if (beat % 2 === 0) {
            const bass = BASS[Math.floor(step / 8)][(beat / 2) % 2];
            tone("music", bass, delay, STEP * 1.4, "sine", 0.3);
        } else {
            tone("music", 6000, delay, 0.03, "square", 0.02); // off-beat tick
        }
    }

    return {
        unlock,
        play,
        engine,
        music,
        stop() {
            VoiceManager.stop();
            Object.values(clips).forEach((audio) => audio.pause());
        },
        achievement(audio) {
            VoiceManager.stop();
            if (muted || !audio) return;
            audio.currentTime = 0;
            start(audio, volumes.effects);
        },
        setVolume(channel, value) {
            if (channel === "voice") return VoiceManager.setVolume(value);
            volumes[channel] = value;
            applyVolumes();
        },
        toggleMute() {
            muted = !muted;
            VoiceManager.setMuted(muted);
            applyVolumes();
            if (muted) this.stop();
            return muted;
        },
    };
})();
