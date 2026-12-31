/** Distance achievement popup: shows one milestone at a time with confetti and its own sound. */
const MilestonePopup = (() => {
    const box = document.getElementById("milestone");
    const sounds = {};
    let remaining = 0,
        playing = null;

    for (const { distance, file } of CONFIG.milestones) {
        const audio = new Audio(`${CONFIG.audioFolder}/achievements/${file}`);
        audio.addEventListener(
            "canplaythrough",
            () => (sounds[distance] = audio),
            { once: true },
        );
    }

    function confetti(count) {
        const colors = ["#ffd23f", "#e32636", "#4caf3d", "#2f9bea", "#fff"];
        const pieces = Array.from({ length: count }, (_, i) => {
            const piece = document.createElement("i");
            piece.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${Math.random() * 1.2}s`;
            piece.style.setProperty("--drift", `${Math.random() * 160 - 80}px`);
            return piece;
        });
        box.querySelector(".confetti").replaceChildren(...pieces);
    }

    function hide() {
        box.hidden = true;
        playing?.pause();
        playing = null;
    }

    return {
        show({ distance, icon, text, tier, pieces }) {
            box.dataset.tier = tier;
            box.querySelector(".icon").textContent = icon;
            box.querySelector(".metres").textContent = `${distance}m`;
            box.querySelector(".message").textContent = text;
            confetti(pieces);
            box.hidden = false;
            remaining = CONFIG.milestoneSeconds;
            playing = sounds[distance] ?? null;
            SoundManager.achievement(playing);
        },
        /** Counts down with the game loop. Returns true once, when the popup has finished. */
        update(dt) {
            if ((remaining -= dt) > 0) return false;
            hide();
            return true;
        },
        hide,
    };
})();
