/**
 * Random voice reactions from voices/<category>/<category>_NN.mp3.
 * To add a recording, drop in the file and raise that category's count.
 */
const VoiceManager = (() => {
    // count = number of recordings in the category's folder.
    const VOICES = {
        crash: { priority: 3, count: 4 },
        restart: { priority: 2, count: 4 },
        start: { priority: 2, count: 4 },
        backflip: { priority: 1, count: 4 },
        frontflip: { priority: 1, count: 4 },
        high_jump: { priority: 1, count: 4 },
        perfect_landing: { priority: 1, count: 4 },
        low_fuel: { priority: 1, count: 4, cooldown: 10 },
    };
    const clips = {},
        lastPick = {},
        lastTime = {};
    let current = null,
        volume = 0.7,
        muted = false;

    for (const [name, voice] of Object.entries(VOICES)) {
        clips[name] = [];
        for (let i = 1; i <= voice.count; i++) {
            const audio = new Audio(
                `${CONFIG.audioFolder}/${name}/${name}_${String(i).padStart(2, "0")}.mp3`,
            );
            // Missing files never fire this event, so they are simply never picked.
            audio.addEventListener(
                "canplaythrough",
                () => clips[name].push(audio),
                { once: true },
            );
        }
    }

    /** Random index that differs from the previous one whenever there is a choice. */
    function pickIndex(name, count) {
        const previous = lastPick[name];
        if (count < 2) return 0;
        if (previous === undefined || previous >= count)
            return (lastPick[name] = Math.floor(Math.random() * count));
        const step = 1 + Math.floor(Math.random() * (count - 1));
        return (lastPick[name] = (previous + step) % count);
    }

    function stop() {
        current?.audio?.pause();
        current = null;
    }

    function release(token) {
        if (current === token) current = null;
    }

    /** Returns true if a voice started. A voice only interrupts one of lower priority. */
    function playRandomVoice(name) {
        const voice = VOICES[name],
            now = performance.now() / 1000;
        if (
            !voice ||
            muted ||
            now - (lastTime[name] ?? -Infinity) < (voice.cooldown ?? 1)
        )
            return false;
        if (
            current &&
            now < current.expires &&
            current.priority >= voice.priority
        )
            return false;
        const recorded = clips[name];
        if (!recorded.length) return false;
        stop();
        lastTime[name] = now;
        const token = (current = {
            priority: voice.priority,
            expires: now + 4,
        });
        token.audio = recorded[pickIndex(name, recorded.length)];
        token.audio.currentTime = 0;
        token.audio.volume = volume;
        token.audio.onended = () => release(token);
        token.audio.play().catch(() => release(token));
        return true;
    }

    return {
        playRandomVoice,
        stop,
        setVolume(value) {
            volume = value;
            if (current?.audio) current.audio.volume = value;
        },
        setMuted(value) {
            muted = value;
            if (muted) stop();
        },
    };
})();
