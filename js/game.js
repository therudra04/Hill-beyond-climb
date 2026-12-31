const $ = (id) => document.getElementById(id);
const renderer = new Renderer($("game"));
const input = { gas: false, brake: false };
const KEYS = {
    ArrowRight: "gas",
    KeyD: "gas",
    ArrowLeft: "brake",
    KeyA: "brake",
};
let state,
    mode = "menu",
    last = 0,
    pending = 0;
let best = 0;
try {
    best = Number(localStorage.getItem("giggle-best")) || 0;
} catch {
    /* storage blocked */
}

function newState() {
    const terrain = new Terrain(1 + Math.floor(Math.random() * 2147483000));
    const vehicle = new Vehicle(terrain);
    return {
        terrain,
        vehicle,
        stunts: new StuntTracker(),
        pickups: [],
        dust: [],
        shake: 0,
        camera: { x: 0, y: 0 },
        nextMilestone: 0,
        heard: { air: 0, knock: 0 },
        fuel: 100,
        coins: 0,
        points: 0,
        distance: 0,
        spawned: 500,
        emptyTime: 0,
    };
}

function spawnPickups() {
    while (state.spawned < state.vehicle.body.x + 1500) {
        const x = (state.spawned += 450);
        const fuel = (x - 500) % 1800 === 0;
        for (let i = 0; i < (fuel ? 1 : 5); i++) {
            const px = x + i * 34;
            state.pickups.push({
                x: px,
                y: state.terrain.height(px) - 40,
                fuel,
            });
        }
    }
}

function toast(text) {
    const el = $("toast");
    el.textContent = text;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => (el.textContent = ""), 1600);
}

function reward({ flips, type, bigJump, perfect }) {
    // One voice per landing: flip first, then high jump, then perfect landing.
    const voice = flips
        ? type
        : bigJump
          ? "high_jump"
          : perfect
            ? "perfect_landing"
            : null;
    if (voice) VoiceManager.playRandomVoice(voice);
    if (perfect && !flips && !bigJump) toast("PERFECT LANDING!");
    if (flips) {
        if (flips > 1) SoundManager.play("multi_flip");
        const prefix = ["", "", "DOUBLE ", "TRIPLE "][flips] ?? `${flips}x `;
        state.points += flips * 100;
        toast(`${prefix}${type.toUpperCase()}! +${flips * 100}`);
    } else if (bigJump) {
        state.points += 60;
        toast("AIR TIME! +60");
    }
}

function crash() {
    mode = "crash";
    input.gas = input.brake = false;
    state.vehicle.driver.crash(state.vehicle.body.vx < 0 ? -1 : 1);
    state.shake = 14;
    toast("BONK!");
    VoiceManager.playRandomVoice("crash");
}

function end(reason) {
    mode = "over";
    input.gas = input.brake = false;
    best = Math.max(best, state.distance);
    try {
        localStorage.setItem("giggle-best", best);
    } catch {
        /* storage blocked */
    }
    SoundManager.engine(null);
    SoundManager.play("game_over");
    $("title").textContent = reason;
    $("summary").textContent =
        `Distance: ${state.distance} m\nBest: ${best} m\nCoins: ${state.coins}\nStunt points: ${state.points}`;
    $("start").textContent = "Restart";
    $("panel").hidden = false;
}

function start() {
    const isRestart = mode !== "menu";
    SoundManager.stop();
    MilestonePopup.hide();
    state = newState();
    mode = "play";
    $("panel").hidden = true;
    $("toast").textContent = "";
    $("pause").textContent = "Pause";
    SoundManager.unlock();
    VoiceManager.playRandomVoice(isRestart ? "restart" : "start");
}

/** One sound per action: pedal press, take-off, touchdown and body knock. */
function motionSounds(dt) {
    const { vehicle, heard } = state;
    if (input.gas && !heard.gas) SoundManager.play("acceleration");
    if (input.brake && !heard.brake) SoundManager.play("braking");
    heard.gas = input.gas;
    heard.brake = input.brake;
    heard.knock -= dt;
    if (vehicle.touching && !heard.touching && heard.knock <= 0) {
        SoundManager.play("collision");
        heard.knock = 0.5;
    }
    heard.touching = vehicle.touching;
    if (!vehicle.grounded) {
        heard.air += dt;
        if (heard.air > 0.15 && !heard.jumped) {
            SoundManager.play("jump");
            heard.jumped = true;
        }
    } else {
        if (heard.jumped && !vehicle.frontHit) SoundManager.play("landing");
        heard.air = 0;
        heard.jumped = false;
    }
}

function step(dt) {
    const { vehicle } = state,
        body = vehicle.body;
    const controls = state.fuel > 0 ? input : { gas: false, brake: false };
    vehicle.impact = 0;
    vehicle.update(dt, controls);
    if (vehicle.crashed) return crash();
    if (body.x < 40) {
        body.vx = Math.max(body.vx, 50);
    }
    const result = state.stunts.update(dt, vehicle);
    if (result) reward(result);
    if (vehicle.impact > 250) {
        state.shake = 7;
        for (const w of vehicle.wheels)
            state.dust.push({ x: w.x, y: w.y + 12, life: 1 });
    }
    motionSounds(dt);
    if (vehicle.frontHit) {
        state.shake = 9;
        SoundManager.play("front_wheel_impact");
        navigator.vibrate?.(40);
    }
    state.fuel = Math.max(0, state.fuel - CONFIG.fuelPerSecond * dt);
    if (state.fuel === 0 && !state.emptyTime) SoundManager.play("fuel_empty");
    // Announce once per warning; refuelling re-arms it.
    if (state.fuel >= CONFIG.lowFuel) state.fuelWarned = false;
    else if (!state.fuelWarned)
        state.fuelWarned = VoiceManager.playRandomVoice("low_fuel");
    state.emptyTime = state.fuel === 0 ? state.emptyTime + dt : 0;
    if (state.emptyTime > 3) {
        end("Tank empty. Push it yourself!");
    }
}

function frameUpdate(dt) {
    const { vehicle, camera } = state,
        body = vehicle.body;
    spawnPickups();
    state.pickups = state.pickups.filter((p) => {
        const taken = [body, ...vehicle.wheels].some(
            (o) => Math.hypot(o.x - p.x, o.y - p.y) < 34,
        );
        if (taken) {
            if (p.fuel) state.fuel = 100;
            else state.coins += 1;
            SoundManager.play(p.fuel ? "fuel_refill" : "coin_collect");
            if (p.fuel) toast("Glug glug!");
        }
        return !taken && p.x > body.x - 900;
    });
    state.dust = state.dust.filter((d) => (d.life -= dt * 2) > 0);
    state.shake *= Math.exp(-8 * dt);
    const ease = 1 - Math.exp(-5 * dt);
    const lead = Math.max(-80, Math.min(160, body.vx * 0.3));
    camera.x += (body.x - renderer.width * 0.35 + lead - camera.x) * ease;
    camera.y += (body.y - renderer.height * 0.55 - camera.y) * ease;
    const top = body.y - renderer.height * 0.8,
        bottom = body.y - renderer.height * 0.2;
    camera.y = Math.min(bottom, Math.max(top, camera.y));
    state.distance = Math.max(state.distance, Math.floor((body.x - 120) / 40));
    SoundManager.engine(Math.abs(body.vx));
}

/** Pauses the run for the next milestone. The index guarantees once per run. */
function celebrate() {
    const milestone = CONFIG.milestones[state.nextMilestone];
    if (mode !== "play" || !milestone || state.distance < milestone.distance)
        return;
    state.nextMilestone += 1;
    mode = "milestone";
    MilestonePopup.show(milestone);
}

function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    if (mode === "play") {
        pending += dt;
        while (pending >= CONFIG.step && mode === "play") {
            step(CONFIG.step);
            pending -= CONFIG.step;
        }
        frameUpdate(dt);
        celebrate();
    } else if (mode === "milestone" && MilestonePopup.update(dt)) {
        mode = "play";
    }
    if (mode === "crash") {
        const { driver } = state.vehicle;
        driver.animate(dt);
        state.shake *= Math.exp(-6 * dt);
        if (driver.crashTime > 1.6) end("Head met hill. Hill won.");
    }
    if (mode !== "play") SoundManager.engine(null);
    const audible = mode === "play" || mode === "crash";
    SoundManager.music(audible ? "play" : mode === "over" ? "stop" : "pause");
    renderer.draw(state);
    $("distance").textContent = `${state.distance} m`;
    $("score").textContent = `${state.coins} coins | ${state.points} pts`;
    $("fuel").value = state.fuel;
    requestAnimationFrame(loop);
}

function togglePause() {
    if (mode !== "play" && mode !== "paused") return;
    mode = mode === "play" ? "paused" : "play";
    $("pause").textContent = mode === "paused" ? "Resume" : "Pause";
    SoundManager.stop();
}

addEventListener("keydown", (e) => {
    if (KEYS[e.code]) {
        input[KEYS[e.code]] = true;
        $(KEYS[e.code]).classList.add("down");
        e.preventDefault();
    }
    if (e.code === "KeyP") togglePause();
    if (e.code === "KeyR" && mode !== "menu" && mode !== "crash") start();
});
addEventListener("keyup", (e) => {
    if (KEYS[e.code]) {
        input[KEYS[e.code]] = false;
        $(KEYS[e.code]).classList.remove("down");
    }
});
addEventListener("blur", () => (input.gas = input.brake = false));
for (const name of ["gas", "brake"]) {
    const button = $(name);
    const set = (down) => {
        input[name] = down;
        button.classList.toggle("down", down);
    };
    button.addEventListener("pointerdown", (e) => {
        button.setPointerCapture(e.pointerId);
        set(true);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
        button.addEventListener(type, () => set(false));
}
$("start").addEventListener("click", (e) => {
    e.target.blur();
    start();
});
$("pause").addEventListener("click", togglePause);
$("mute").addEventListener(
    "click",
    (e) =>
        (e.target.textContent = SoundManager.toggleMute() ? "Unmute" : "Mute"),
);
for (const channel of ["effects", "music", "voice"]) {
    $(`${channel}-volume`).addEventListener("input", (e) =>
        SoundManager.setVolume(channel, Number(e.target.value)),
    );
}
for (const id of ["start", "pause", "mute"]) {
    $(id).addEventListener("click", () => SoundManager.play("button"));
}
addEventListener("resize", () => renderer.resize());

renderer.resize();
state = newState();
requestAnimationFrame(loop);
