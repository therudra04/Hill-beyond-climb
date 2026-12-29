/**
 * Random voice reactions. Recordings live in voices/<category>/<category>_NN.mp3.
 * To add a fifth voice, add a line to the category and drop in the matching file.
 * The text is spoken by the browser only while a category has no recordings.
 */
const VoiceManager = (() => {
    const VOICES = {
        crash: {
            priority: 3,
            lines: [
                "Aaaaah! My head!",
                "Oh no, no, no!",
                "Well, that was embarrassing.",
                "Ten out of ten. For falling.",
            ],
        },
        restart: {
            priority: 2,
            lines: [
                "Let's go again!",
                "Round two!",
                "The comeback starts now!",
                "This time, use the wheels.",
            ],
        },
        backflip: {
            priority: 1,
            lines: [
                "Let's go!",
                "Backflip king!",
                "Wait, did you mean that?",
                "Achievement unlocked: upside down!",
            ],
        },
        frontflip: {
            priority: 1,
            lines: [
                "Face first, and fine!",
                "Frontflip fantastic!",
                "What a somersault!",
                "Grandma would be proud!",
            ],
        },
        high_jump: {
            priority: 1,
            lines: [
                "I can see my house!",
                "Wheeeeee!",
                "Cleared for takeoff!",
                "Birds, move aside!",
            ],
        },
        perfect_landing: {
            priority: 1,
            lines: ["Perfect!", "Nailed it!", "Butter smooth!", "Chef's kiss!"],
        },
        low_fuel: {
            priority: 1,
            cooldown: 10,
            lines: [
                "Need some fuel!",
                "We are running on fumes!",
                "Feed me petrol!",
                "Please do not make me push.",
            ],
        },
    };
    const clips = {},
        lastPick = {},
        lastTime = {};
    let current = null,
        volume = 0.7,
        muted = false;

    for (const [name, voice] of Object.entries(VOICES)) {
        clips[name] = [];
        voice.lines.forEach((_, i) => {
            const audio = new Audio(
                `voices/${name}/${name}_${String(i + 1).padStart(2, "0")}.mp3`,
            );
            // Missing files never fire this event, so they are simply never picked.
            audio.addEventListener(
                "canplaythrough",
                () => clips[name].push(audio),
                { once: true },
            );
        });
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
        window.speechSynthesis?.cancel();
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
        stop();
        lastTime[name] = now;
        const token = (current = {
            priority: voice.priority,
            expires: now + 4,
        });
        const recorded = clips[name];
        if (recorded.length) {
            token.audio = recorded[pickIndex(name, recorded.length)];
            token.audio.currentTime = 0;
            token.audio.volume = volume;
            token.audio.onended = () => release(token);
            token.audio.play().catch(() => release(token));
        } else if (window.speechSynthesis) {
            const speech = new SpeechSynthesisUtterance(
                voice.lines[pickIndex(name, voice.lines.length)],
            );
            Object.assign(speech, { pitch: 1.6, rate: 1.15, volume });
            speech.onend = speech.onerror = () => release(token);
            speechSynthesis.speak(speech);
        }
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
