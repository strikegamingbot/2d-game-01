const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const motes = Array.from({ length: 76 }, (_, index) => ({
  x: ((index * 47.17) % 101) / 101,
  y: ((index * 29.31) % 97) / 97,
  size: 0.6 + ((index * 13) % 15) / 10,
  speed: 0.012 + ((index * 7) % 13) / 1000,
  phase: index * 1.71,
}));

const flora = [
  [0.07, 0.8, 0.8],
  [0.15, 0.85, 1.15],
  [0.24, 0.79, 0.7],
  [0.73, 0.82, 0.9],
  [0.82, 0.86, 1.25],
  [0.94, 0.81, 0.8],
];

let width = 0;
let height = 0;
let animationFrame = 0;
const pointer = { x: 0, y: 0, active: false, thrust: false };

const bubbles = Array.from({ length: 38 }, (_, index) => ({
  x: ((index * 61.73) % 101) / 101,
  y: ((index * 37.19) % 97) / 97,
  radius: 1 + ((index * 9) % 19) / 6,
  speed: 0.018 + ((index * 5) % 14) / 900,
  phase: index * 0.91,
}));

const underwaterAudio = {
  context: null,
  master: null,
  ambient: null,
  propulsion: null,
  muted: false,
  initialized: false,
  lastSonarAt: 0,
};

function initUnderwaterAudio() {
  if (underwaterAudio.initialized) {
    if (underwaterAudio.context?.state === "suspended") {
      underwaterAudio.context.resume();
    }
    return;
  }
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const audioContext = new AudioContext();
  const master = audioContext.createGain();
  master.gain.value = underwaterAudio.muted ? 0 : 0.16;
  master.connect(audioContext.destination);

  const drone = audioContext.createOscillator();
  const droneGain = audioContext.createGain();
  drone.type = "sine";
  drone.frequency.value = 38;
  droneGain.gain.value = 0.11;
  drone.connect(droneGain);
  droneGain.connect(master);
  drone.start();

  const harmonic = audioContext.createOscillator();
  const harmonicGain = audioContext.createGain();
  harmonic.type = "triangle";
  harmonic.frequency.value = 57;
  harmonicGain.gain.value = 0.025;
  harmonic.connect(harmonicGain);
  harmonicGain.connect(master);
  harmonic.start();

  const noiseBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let index = 0; index < noiseData.length; index += 1) {
    noiseData[index] = (Math.random() * 2 - 1) * 0.16;
  }
  const noise = audioContext.createBufferSource();
  const noiseFilter = audioContext.createBiquadFilter();
  const noiseGain = audioContext.createGain();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  noiseFilter.type = "lowpass";
  noiseFilter.frequency.value = 420;
  noiseFilter.Q.value = 0.7;
  noiseGain.gain.value = 0.08;
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(master);
  noise.start();

  const propulsion = audioContext.createOscillator();
  const propulsionGain = audioContext.createGain();
  propulsion.type = "sawtooth";
  propulsion.frequency.value = 54;
  propulsionGain.gain.value = 0;
  propulsion.connect(propulsionGain);
  propulsionGain.connect(master);
  propulsion.start();

  underwaterAudio.context = audioContext;
  underwaterAudio.master = master;
  underwaterAudio.propulsion = { oscillator: propulsion, gain: propulsionGain };
  underwaterAudio.initialized = true;
}

function setAudioMuted(muted) {
  underwaterAudio.muted = muted;
  if (underwaterAudio.master && underwaterAudio.context) {
    underwaterAudio.master.gain.cancelScheduledValues(underwaterAudio.context.currentTime);
    underwaterAudio.master.gain.linearRampToValueAtTime(
      muted ? 0 : 0.16,
      underwaterAudio.context.currentTime + 0.12,
    );
  }
  try {
    localStorage.setItem("nauticlus-audio-muted", String(muted));
  } catch (_) {}
}

function playTone(frequency, duration = 0.12, volume = 0.08, type = "sine", endFrequency = null) {
  initUnderwaterAudio();
  if (underwaterAudio.muted || !underwaterAudio.context || !underwaterAudio.master) return;
  const audioContext = underwaterAudio.context;
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (endFrequency) {
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(underwaterAudio.master);
  oscillator.start(now);
  oscillator.stop(now + duration + 0.02);
}

function playSonar(distance = 500) {
  const pitch = clamp(220 - distance / 5, 80, 220);
  playTone(pitch, 0.16, 0.08, "sine", pitch * 0.72);
}

function playCollision() {
  playTone(72, 0.22, 0.12, "square", 42);
}

function playDock() {
  playTone(220, 0.12, 0.07, "sine", 330);
  window.setTimeout(() => playTone(330, 0.18, 0.07, "sine", 440), 130);
}

function playValve() {
  playTone(180, 0.09, 0.045, "square", 120);
}

function playCycleComplete() {
  [220, 330, 440].forEach((frequency, index) => {
    window.setTimeout(() => playTone(frequency, 0.22, 0.065, "sine", frequency * 1.02), index * 180);
  });
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const previousWidth = width;
  const previousHeight = height;

  width = bounds.width;
  height = bounds.height;
  if (previousWidth && previousHeight && gameState.craft.x) {
    gameState.craft.x = (gameState.craft.x / previousWidth) * width;
    gameState.craft.y = (gameState.craft.y / previousHeight) * height;
  }
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function drawBackground(time) {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#102e32");
  sky.addColorStop(0.38, "#0b252a");
  sky.addColorStop(0.73, "#07191e");
  sky.addColorStop(1, "#050f14");
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  const distantGlow = context.createRadialGradient(
    width * 0.49,
    height * 0.33,
    0,
    width * 0.49,
    height * 0.33,
    width * 0.62,
  );
  distantGlow.addColorStop(0, "rgba(89, 169, 143, 0.2)");
  distantGlow.addColorStop(1, "rgba(8, 24, 27, 0)");
  context.fillStyle = distantGlow;
  context.fillRect(0, 0, width, height);

  for (let ray = 0; ray < 7; ray += 1) {
    const originX = width * (0.25 + ray * 0.09);
    const drift = Math.sin(time * 0.00012 + ray * 1.3) * width * 0.025;
    const beam = context.createLinearGradient(originX, 0, originX + drift, height * 0.72);
    beam.addColorStop(0, "rgba(143, 215, 179, 0.08)");
    beam.addColorStop(0.7, "rgba(102, 181, 154, 0.025)");
    beam.addColorStop(1, "rgba(102, 181, 154, 0)");
    context.beginPath();
    context.moveTo(originX - width * 0.012, 0);
    context.lineTo(originX + width * 0.024 + drift, height * 0.73);
    context.lineTo(originX + width * 0.082 + drift, height * 0.73);
    context.lineTo(originX + width * 0.007, 0);
    context.closePath();
    context.fillStyle = beam;
    context.fill();
  }
}

function drawDistantTerrain() {
  const ridge = context.createLinearGradient(0, height * 0.57, 0, height * 0.86);
  ridge.addColorStop(0, "#102c2e");
  ridge.addColorStop(1, "#09191c");
  context.beginPath();
  context.moveTo(0, height * 0.69);
  context.bezierCurveTo(width * 0.12, height * 0.64, width * 0.19, height * 0.72, width * 0.31, height * 0.68);
  context.bezierCurveTo(width * 0.42, height * 0.63, width * 0.51, height * 0.7, width * 0.62, height * 0.66);
  context.bezierCurveTo(width * 0.76, height * 0.61, width * 0.85, height * 0.69, width, height * 0.62);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.fillStyle = ridge;
  context.fill();

  context.strokeStyle = "rgba(108, 175, 143, 0.12)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(0, height * 0.69);
  context.bezierCurveTo(width * 0.12, height * 0.64, width * 0.19, height * 0.72, width * 0.31, height * 0.68);
  context.bezierCurveTo(width * 0.42, height * 0.63, width * 0.51, height * 0.7, width * 0.62, height * 0.66);
  context.bezierCurveTo(width * 0.76, height * 0.61, width * 0.85, height * 0.69, width, height * 0.62);
  context.stroke();
}

function drawStation(time) {
  const cx = width * 0.52;
  const cy = height * 0.625;
  const scale = clamp(width / 1050, 0.62, 1.15);
  const rx = height * 0.16 * scale;
  const ry = height * 0.12 * scale;

  context.save();
  context.fillStyle = "rgba(3, 12, 15, 0.65)";
  context.beginPath();
  context.moveTo(cx - rx * 2.7, cy + ry * 0.78);
  context.lineTo(cx - rx * 2.45, cy - ry * 0.5);
  context.lineTo(cx - rx * 1.9, cy - ry * 0.66);
  context.lineTo(cx - rx * 1.45, cy - ry * 0.48);
  context.lineTo(cx + rx * 1.55, cy - ry * 0.48);
  context.lineTo(cx + rx * 2.05, cy - ry * 0.71);
  context.lineTo(cx + rx * 2.55, cy - ry * 0.47);
  context.lineTo(cx + rx * 2.75, cy + ry * 0.76);
  context.closePath();
  context.fill();

  const metal = context.createLinearGradient(0, cy - ry, 0, cy + ry);
  metal.addColorStop(0, "#254644");
  metal.addColorStop(0.45, "#142d30");
  metal.addColorStop(1, "#0b1c20");

  for (const side of [-1, 1]) {
    const towerX = cx + side * rx * 1.93;
    context.fillStyle = metal;
    context.fillRect(towerX - rx * 0.28, cy - ry * 1.45, rx * 0.56, ry * 2.05);
    context.fillStyle = "#0a191b";
    context.fillRect(towerX - rx * 0.18, cy - ry * 1.28, rx * 0.36, ry * 0.36);
    context.fillStyle = "rgba(100, 202, 166, 0.52)";
    context.fillRect(towerX - rx * 0.13, cy - ry * 1.17, rx * 0.26, 2);
    context.fillStyle = "#264341";
    context.fillRect(towerX - rx * 0.34, cy + ry * 0.47, rx * 0.68, ry * 0.2);
  }

  context.fillStyle = metal;
  context.beginPath();
  context.moveTo(cx - rx * 2.15, cy + ry * 0.55);
  context.lineTo(cx - rx * 2.02, cy - ry * 0.42);
  context.lineTo(cx - rx * 1.5, cy - ry * 0.6);
  context.lineTo(cx - rx * 0.92, cy - ry * 0.48);
  context.lineTo(cx + rx * 0.92, cy - ry * 0.48);
  context.lineTo(cx + rx * 1.5, cy - ry * 0.6);
  context.lineTo(cx + rx * 2.02, cy - ry * 0.42);
  context.lineTo(cx + rx * 2.15, cy + ry * 0.55);
  context.closePath();
  context.fill();

  context.fillStyle = "#081416";
  context.beginPath();
  context.ellipse(cx, cy, rx * 1.08, ry * 1.18, 0, 0, Math.PI * 2);
  context.fill();

  const rimGlow = 0.52 + Math.sin(time * 0.0016) * 0.1;
  context.lineWidth = Math.max(2, rx * 0.075);
  context.strokeStyle = "#243e3c";
  context.beginPath();
  context.ellipse(cx, cy, rx * 0.95, ry * 1.08, 0, 0, Math.PI * 2);
  context.stroke();
  context.lineWidth = Math.max(1, rx * 0.018);
  context.strokeStyle = `rgba(118, 224, 177, ${rimGlow})`;
  context.beginPath();
  context.ellipse(cx, cy, rx * 0.87, ry * 0.99, 0, Math.PI * 1.05, Math.PI * 1.95);
  context.stroke();

  const chamber = context.createRadialGradient(cx, cy + ry * 0.56, 0, cx, cy + ry * 0.56, rx * 0.73);
  chamber.addColorStop(0, "rgba(83, 196, 151, 0.48)");
  chamber.addColorStop(0.45, "rgba(20, 72, 63, 0.38)");
  chamber.addColorStop(1, "rgba(4, 17, 20, 0.88)");
  context.fillStyle = chamber;
  context.beginPath();
  context.ellipse(cx, cy, rx * 0.76, ry * 0.91, 0, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "rgba(103, 158, 133, 0.48)";
  context.lineWidth = 1;
  for (let spoke = 0; spoke < 12; spoke += 1) {
    const angle = (Math.PI * 2 * spoke) / 12;
    context.beginPath();
    context.moveTo(cx + Math.cos(angle) * rx * 0.83, cy + Math.sin(angle) * ry * 0.93);
    context.lineTo(cx + Math.cos(angle) * rx * 1.03, cy + Math.sin(angle) * ry * 1.15);
    context.stroke();
  }

  for (const side of [-1, 1]) {
    context.fillStyle = "rgba(111, 226, 177, 0.58)";
    context.fillRect(cx + side * rx * 1.24 - 2, cy - ry * 0.37, 4, 3);
    context.fillRect(cx + side * rx * 1.6 - 2, cy - ry * 0.34, 4, 3);
  }

  for (let chamber = 0; chamber < 3; chamber += 1) {
    const chamberX = cx - rx * 1.48 + chamber * rx * 1.48;
    context.fillStyle = "#183433";
    context.fillRect(chamberX - rx * 0.38, cy - ry * 0.18, rx * 0.76, ry * 0.66);
    context.fillStyle = chamber === 0 ? "rgba(91, 189, 151, 0.42)" : "rgba(74, 129, 116, 0.28)";
    context.fillRect(chamberX - rx * 0.29, cy - ry * 0.09, rx * 0.58, ry * 0.38);
    context.strokeStyle = "rgba(144, 208, 185, 0.32)";
    context.strokeRect(chamberX - rx * 0.29, cy - ry * 0.09, rx * 0.58, ry * 0.38);
  }

  context.strokeStyle = "rgba(112, 176, 153, 0.5)";
  context.lineWidth = Math.max(2, rx * 0.04);
  context.beginPath();
  context.moveTo(cx - rx * 2.2, cy + ry * 0.18);
  context.lineTo(cx - rx * 2.2, cy - ry * 0.72);
  context.lineTo(cx - rx * 1.58, cy - ry * 0.72);
  context.moveTo(cx + rx * 2.2, cy + ry * 0.18);
  context.lineTo(cx + rx * 2.2, cy - ry * 0.72);
  context.lineTo(cx + rx * 1.58, cy - ry * 0.72);
  context.stroke();

  for (const side of [-1, 1]) {
    for (let valve = 0; valve < 3; valve += 1) {
      const valveX = cx + side * (rx * (1.18 + valve * 0.34));
      const valveY = cy - ry * (0.72 - (valve % 2) * 0.08);
      context.fillStyle = "#3a6257";
      context.beginPath();
      context.arc(valveX, valveY, Math.max(4, rx * 0.07), 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = "rgba(167, 224, 202, 0.7)";
      context.beginPath();
      context.moveTo(valveX - 5, valveY);
      context.lineTo(valveX + 5, valveY);
      context.moveTo(valveX, valveY - 5);
      context.lineTo(valveX, valveY + 5);
      context.stroke();
    }
  }

  context.fillStyle = "#182f30";
  context.fillRect(cx - rx * 2.48, cy + ry * 0.65, rx * 4.96, ry * 0.18);
  context.strokeStyle = "rgba(102, 179, 146, 0.26)";
  context.beginPath();
  context.moveTo(cx - rx * 2.55, cy + ry * 0.64);
  context.lineTo(cx + rx * 2.55, cy + ry * 0.64);
  context.stroke();
  context.restore();
}

function drawSeafloor() {
  const floor = context.createLinearGradient(0, height * 0.73, 0, height);
  floor.addColorStop(0, "#142d2a");
  floor.addColorStop(0.32, "#0c201f");
  floor.addColorStop(1, "#071215");
  context.beginPath();
  context.moveTo(0, height * 0.81);
  context.bezierCurveTo(width * 0.15, height * 0.78, width * 0.2, height * 0.86, width * 0.34, height * 0.82);
  context.bezierCurveTo(width * 0.49, height * 0.78, width * 0.56, height * 0.84, width * 0.68, height * 0.8);
  context.bezierCurveTo(width * 0.82, height * 0.77, width * 0.88, height * 0.84, width, height * 0.79);
  context.lineTo(width, height);
  context.lineTo(0, height);
  context.closePath();
  context.fillStyle = floor;
  context.fill();

  context.strokeStyle = "rgba(142, 194, 147, 0.13)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(0, height * 0.81);
  context.bezierCurveTo(width * 0.15, height * 0.78, width * 0.2, height * 0.86, width * 0.34, height * 0.82);
  context.bezierCurveTo(width * 0.49, height * 0.78, width * 0.56, height * 0.84, width * 0.68, height * 0.8);
  context.bezierCurveTo(width * 0.82, height * 0.77, width * 0.88, height * 0.84, width, height * 0.79);
  context.stroke();

  for (let rock = 0; rock < 28; rock += 1) {
    const x = ((rock * 83.3) % 103) / 103 * width;
    const y = height * (0.84 + ((rock * 7) % 13) / 100);
    const size = 2 + ((rock * 11) % 12);
    context.fillStyle = rock % 3 === 0 ? "#1b3430" : "#102522";
    context.beginPath();
    context.ellipse(x, y, size * 1.7, size * 0.72, (rock % 5) * 0.18, 0, Math.PI * 2);
    context.fill();
  }
}

function drawBioluminescence(time) {
  flora.forEach(([x, baseY, size], index) => {
    const baseX = x * width;
    const base = baseY * height;
    const sway = Math.sin(time * 0.0008 + index * 1.9) * 5 * size;
    const stemHeight = height * 0.055 * size;
    const tipX = baseX + sway;
    const tipY = base - stemHeight;
    const glow = context.createRadialGradient(tipX, tipY, 1, tipX, tipY, 19 * size);
    glow.addColorStop(0, "rgba(124, 255, 190, 0.36)");
    glow.addColorStop(1, "rgba(124, 255, 190, 0)");
    context.fillStyle = glow;
    context.fillRect(tipX - 20 * size, tipY - 20 * size, 40 * size, 40 * size);

    context.strokeStyle = "rgba(105, 179, 136, 0.76)";
    context.lineWidth = 1.4 * size;
    context.beginPath();
    context.moveTo(baseX, base);
    context.quadraticCurveTo(baseX - sway, base - stemHeight * 0.56, tipX, tipY);
    context.stroke();

    context.fillStyle = index % 2 === 0 ? "#b3f6b6" : "#83dcb0";
    context.beginPath();
    context.ellipse(tipX, tipY, 2.2 * size, 4 * size, sway * 0.04, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(115, 177, 132, 0.72)";
    context.beginPath();
    context.ellipse(baseX - 5 * size, base - 4 * size, 7 * size, 2.4 * size, -0.3, 0, Math.PI * 2);
    context.ellipse(baseX + 6 * size, base - 3 * size, 6 * size, 2 * size, 0.3, 0, Math.PI * 2);
    context.fill();
  });
}

function drawNodeTwo(time) {
  if (!gameState.started) {
    return;
  }
  const x = width * 0.82;
  const y = height * 0.66;
  const active = gameState.nodeStage === 2;
  const pulse = 0.5 + Math.sin(time * 0.003) * 0.12;
  context.strokeStyle = active ? "rgba(123, 216, 183, 0.34)" : "rgba(123, 216, 183, 0.08)";
  context.lineWidth = 1;
  context.setLineDash([5, 8]);
  context.beginPath();
  context.moveTo(width * 0.52, height * 0.625);
  context.bezierCurveTo(width * 0.64, height * 0.58, width * 0.72, height * 0.69, x, y);
  context.stroke();
  context.setLineDash([]);
  context.save();
  context.translate(x, y);

  context.strokeStyle = active ? `rgba(124, 223, 188, ${pulse})` : "rgba(112, 156, 146, 0.22)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-42, 14);
  context.lineTo(-42, -18);
  context.lineTo(-18, -18);
  context.lineTo(-18, 14);
  context.moveTo(18, 14);
  context.lineTo(18, -18);
  context.lineTo(42, -18);
  context.lineTo(42, 14);
  context.stroke();

  context.fillStyle = active ? "#173f38" : "#102825";
  context.fillRect(-36, -14, 72, 28);
  context.strokeStyle = active ? "rgba(167, 233, 207, 0.62)" : "rgba(137, 177, 166, 0.28)";
  context.strokeRect(-27, -8, 54, 16);

  context.fillStyle = active ? "#86d7b8" : "#55776c";
  context.beginPath();
  context.arc(0, 0, 5, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = active ? "rgba(166, 231, 207, 0.7)" : "rgba(137, 177, 166, 0.32)";
  context.font = `${clamp(width / 1050, 0.7, 1) * 8}px Consolas, monospace`;
  context.textAlign = "center";
  context.fillText("N-02", 0, 32);
  context.restore();
}

function drawEnvironmentalAnimations(time) {
  const seconds = time / 1000;
  const pressureStrength = clamp((gameState.pressureTarget - 4) / 11, 0.1, 1);
  const activeCycle = gameState.cycleRunning;
  const ventIntensity = 0.7 + Math.sin(seconds * 1.8) * 0.18;

  for (const bubble of bubbles) {
    const y = ((bubble.y * height - time * bubble.speed) % height + height) % height;
    const x = bubble.x * width + Math.sin(seconds * 1.1 + bubble.phase) * (4 + bubble.radius);
    context.strokeStyle = `rgba(166, 220, 202, ${0.12 + bubble.radius * 0.018})`;
    context.lineWidth = 0.7;
    context.beginPath();
    context.arc(x, y, bubble.radius, 0, Math.PI * 2);
    context.stroke();
    if (bubble.radius > 2.2) {
      context.beginPath();
      context.moveTo(x - bubble.radius * 0.45, y - bubble.radius * 0.35);
      context.lineTo(x - bubble.radius * 0.12, y - bubble.radius * 0.7);
      context.stroke();
    }
  }

  const ventX = width * 0.86;
  const ventY = height * 0.795;
  context.save();
  for (let particle = 0; particle < 18; particle += 1) {
    const life = (seconds * (0.16 + particle % 4 * 0.018) + particle * 0.137) % 1;
    const rise = life * height * 0.24;
    const spread = Math.sin(particle * 2.1 + seconds * 2.2) * (6 + life * 16);
    const radius = 3 + life * 10;
    context.beginPath();
    context.arc(ventX + spread, ventY - rise, radius, 0, Math.PI * 2);
    context.fillStyle = `rgba(166, 219, 198, ${0.13 * (1 - life) * ventIntensity})`;
    context.fill();
  }
  context.restore();

  if (activeCycle || gameState.valves.size > 0) {
    const stationX = width * 0.52;
    const stationY = height * 0.625;
    const steamSources = [
      [stationX - width * 0.105, stationY - height * 0.06],
      [stationX + width * 0.105, stationY - height * 0.06],
      [stationX - width * 0.035, stationY - height * 0.095],
    ];
    for (let sourceIndex = 0; sourceIndex < steamSources.length; sourceIndex += 1) {
      const [sourceX, sourceY] = steamSources[sourceIndex];
      for (let steamIndex = 0; steamIndex < 7; steamIndex += 1) {
        const life = (seconds * (0.38 + pressureStrength * 0.18) + steamIndex * 0.143 + sourceIndex * 0.21) % 1;
        const drift = Math.sin(seconds * 2.4 + steamIndex * 1.7 + sourceIndex) * (5 + life * 12);
        const radius = 2 + life * (9 + pressureStrength * 5);
        context.beginPath();
        context.arc(sourceX + drift, sourceY - life * height * 0.13, radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(202, 229, 216, ${0.12 * (1 - life) * pressureStrength})`;
        context.fill();
      }
    }

    context.save();
    context.translate(stationX, stationY);
    for (let ring = 0; ring < 3; ring += 1) {
      const ringProgress = (seconds * (0.32 + pressureStrength * 0.16) + ring * 0.34) % 1;
      context.strokeStyle = `rgba(164, 229, 202, ${0.24 * (1 - ringProgress)})`;
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(
        0,
        0,
        height * (0.07 + ringProgress * 0.11),
        height * (0.055 + ringProgress * 0.09),
        0,
        0,
        Math.PI * 2,
      );
      context.stroke();
    }
    context.restore();

    for (let chamber = 0; chamber < 3; chamber += 1) {
      const chamberX = stationX - width * 0.078 + chamber * width * 0.078;
      for (let bleed = 0; bleed < 3; bleed += 1) {
        const life = (seconds * 0.5 + bleed * 0.28 + chamber * 0.11) % 1;
        context.beginPath();
        context.arc(
          chamberX + Math.sin(seconds * 3 + bleed + chamber) * 4,
          stationY - 28 - life * 34,
          1.5 + life * 4,
          0,
          Math.PI * 2,
        );
        context.fillStyle = `rgba(218, 236, 226, ${0.16 * (1 - life)})`;
        context.fill();
      }
    }
    if (gameState.hull <= 0) {
      showFailure();
    }
  }
  if (gameState.hull <= 0) {
      showFailure();
  }
}

function drawThermalVent(time) {
  const x = width * 0.86;
  const y = height * 0.795;
  const pulse = 0.72 + Math.sin(time * 0.0018) * 0.12;
  const plume = context.createRadialGradient(x, y - height * 0.13, 1, x, y - height * 0.13, height * 0.23);
  plume.addColorStop(0, `rgba(106, 224, 176, ${0.14 * pulse})`);
  plume.addColorStop(1, "rgba(68, 151, 130, 0)");
  context.fillStyle = plume;
  context.fillRect(x - height * 0.24, y - height * 0.38, height * 0.48, height * 0.48);

  context.fillStyle = "#253c33";
  context.beginPath();
  context.moveTo(x - 24, y + 4);
  context.lineTo(x - 15, y - 18);
  context.lineTo(x - 7, y - 12);
  context.lineTo(x + 2, y - 30);
  context.lineTo(x + 8, y - 16);
  context.lineTo(x + 21, y - 7);
  context.lineTo(x + 27, y + 5);
  context.closePath();
  context.fill();
}

function drawMotes(time) {
  for (const mote of motes) {
    const y = ((mote.y * height - time * mote.speed) % height + height) % height;
    const x = mote.x * width + Math.sin(time * 0.00018 + mote.phase) * 9;
    const alpha = 0.2 + (Math.sin(time * 0.001 + mote.phase) + 1) * 0.17;
    context.beginPath();
    context.arc(x, y, mote.size, 0, Math.PI * 2);
    context.fillStyle = `rgba(177, 229, 197, ${alpha})`;
    context.fill();
  }
}

function drawDepthGradient(time) {
  if (!gameState.started) {
    return;
  }
  const bandY = height * (0.7 + Math.sin(time * 0.00022) * 0.09);
  const bandX = width * (0.5 + Math.cos(time * 0.00016) * 0.18);
  gameState.crushBand = bandY;

  context.save();
  const crushGradient = context.createLinearGradient(0, bandY - 30, 0, bandY + 46);
  crushGradient.addColorStop(0, "rgba(5, 13, 16, 0)");
  crushGradient.addColorStop(0.45, "rgba(91, 42, 44, 0.10)");
  crushGradient.addColorStop(0.72, "rgba(154, 66, 58, 0.18)");
  crushGradient.addColorStop(1, "rgba(5, 13, 16, 0)");
  context.fillStyle = crushGradient;
  context.fillRect(0, bandY - 30, width, 76);

  context.setLineDash([7, 12]);
  context.strokeStyle = "rgba(205, 128, 105, 0.24)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(0, bandY);
  context.quadraticCurveTo(bandX, bandY - 24, width, bandY + 7);
  context.stroke();
  context.setLineDash([]);

  context.restore();
}

function drawObjectMarkers(time) {
  if (!gameState.started) return;
  const objects = getWorldObjects(time);
  const craft = gameState.craft;
  let nearest = null;
  let nearestDistance = Infinity;
  for (const object of objects) {
    const distance = Math.hypot(craft.x - object.x, craft.y - object.y);
    if (distance < nearestDistance) {
      nearest = object;
      nearestDistance = distance;
    }
  }
  if (!nearest || nearestDistance > 150) return;
  context.save();
  context.translate(nearest.x, nearest.y);
  context.strokeStyle = nearest.hazard
    ? "rgba(205, 128, 105, 0.34)"
    : "rgba(132, 220, 190, 0.42)";
  context.setLineDash([4, 7]);
  context.beginPath();
  context.arc(0, 0, nearest.radius + 8 + Math.sin(time * 0.004) * 3, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawSonarSweep(time) {
  if (!gameState.started) return;
  const craft = gameState.craft;
  if (!craft.x) return;
  context.save();
  context.translate(craft.x, craft.y);
  const nearestJelly = jellyfish.reduce((nearest, jelly) => {
    const x = jelly.x * width + Math.sin(time * 0.00018 + jelly.phase) * 18;
    const y = jelly.y * height + Math.sin(time * jelly.speed + jelly.phase) * 18;
    const distance = Math.hypot(craft.x - x, craft.y - y);
    return distance < nearest.distance ? { x, y, distance } : nearest;
  }, { distance: Infinity });
  gameState.sonarDistance = nearestJelly.distance;

  const sweepRadius = 28 + (time * 0.035) % 92;
  context.strokeStyle = "rgba(132, 220, 190, 0.08)";
  context.lineWidth = 1;
  context.beginPath();
  context.arc(0, 0, sweepRadius, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawVignette() {
  const edge = context.createRadialGradient(
    width * 0.5,
    height * 0.48,
    height * 0.12,
    width * 0.5,
    height * 0.48,
    Math.max(width, height) * 0.72,
  );
  edge.addColorStop(0, "rgba(0, 0, 0, 0)");
  edge.addColorStop(1, "rgba(1, 8, 10, 0.58)");
  context.fillStyle = edge;
  context.fillRect(0, 0, width, height);
}

const gameState = {
  started: false,
  failed: false,
  depth: 4820,
  externalPressure: 482,
  crushBand: 0,
  sonarDistance: null,
  completed: false,
  paused: false,
  docked: false,
  trayLoaded: false,
  traySlots: [
    { state: "empty", progress: 0 },
    { state: "empty", progress: 0 },
    { state: "empty", progress: 0 },
    { state: "empty", progress: 0 },
  ],
  nodeStage: 1,
  levelIntroActive: false,
  nodeOneConnected: false,
  nodeTwoConnected: false,
  valves: new Set(),
  cycleRunning: false,
  pressureTarget: 11.1,
  temperatureTarget: 121,
  cycleSpeed: 1,
  ballast: { alpha: 25, beta: 25, gamma: 25 },
  ballastSelected: "alpha",
  selectedChamber: "alpha",
  hull: 100,
  lastDamageAt: 0,
  collisionCooldown: 0,
  nearObject: "NONE",
  lastTime: 0,
  craft: { x: 0, y: 0, vx: 0, vy: 0, heading: 0 },
};

const keys = new Set();

const jellyfish = [
  { x: 0.19, y: 0.34, size: 13, speed: 0.00007, phase: 0.4 },
  { x: 0.69, y: 0.46, size: 18, speed: 0.00009, phase: 2.2 },
  { x: 0.87, y: 0.31, size: 11, speed: 0.00006, phase: 4.1 },
];

function getStationTarget() {
  if (gameState.nodeStage === 2) {
    return { x: width * 0.82, y: height * 0.66 };
  }
  return { x: width * 0.52, y: height * 0.625 };
}

function completeNodeTwo() {
  if (gameState.nodeStage !== 2 || gameState.nodeTwoConnected) {
    return;
  }
  gameState.nodeTwoConnected = true;
  playDock();
  gameState.completed = true;
  document.querySelector("#objective-text").textContent = "Two-node link complete";
  document.querySelector("#footer-status").textContent = "NODE II // LINK ESTABLISHED";
  document.querySelector(".system-status").lastChild.textContent = " LEVEL COMPLETE";
  document.querySelector("#node-two-hud").classList.remove("is-active");
  document.querySelector("#node-two-hud").classList.add("is-complete");
  document.querySelector("#node-two-marker").classList.add("is-complete");
  document.querySelector(".route-line").classList.add("is-active");
  setInstrumentStatus("LEVEL COMPLETE", "online");
  setInstrumentProgram(100, "COMPLETE");
  showVictory();
}

function showVictory() {
  window.setTimeout(() => {
    const processed = gameState.traySlots.filter((slot) => slot.state === "processed").length;
    document.querySelector("#victory-samples").textContent = `${processed} / 4`;
    document.querySelector("#victory-hull").textContent = `${gameState.hull}%`;
    victoryOverlay.classList.add("is-active");
    victoryOverlay.setAttribute("aria-hidden", "false");
    playTone(330, 0.16, 0.07, "sine", 440);
  }, 350);
}

function showFailure() {
  if (gameState.failed) return;
  gameState.failed = true;
  gameState.completed = true;
  gameState.paused = false;
  pointer.thrust = false;
  keys.clear();
  failureOverlay.classList.add("is-active");
  failureOverlay.setAttribute("aria-hidden", "false");
  document.querySelector("#footer-status").textContent = "HULL FAILURE // EXPEDITION LOST";
  document.querySelector(".system-status").lastChild.textContent = " VESSEL LOST";
  setInstrumentStatus("HULL FAILURE", "critical");
  playTone(74, 0.45, 0.12, "square", 38);
}

function resetCraft() {
  gameState.craft.x = width * 0.16;
  gameState.craft.y = height * 0.69;
  gameState.craft.vx = 0;
  gameState.craft.vy = 0;
  gameState.craft.heading = 0;
}

function drawSubmersible(time) {
  const craft = gameState.craft;
  if (!craft.x) {
    resetCraft();
  }

  context.save();
  context.translate(craft.x, craft.y);
  context.rotate(clamp(craft.heading, -0.28, 0.28));
  const scale = clamp(width / 1050, 0.72, 1.12);
  context.scale(scale, scale);

  context.shadowColor = "rgba(123, 224, 190, 0.32)";
  context.shadowBlur = 12;

  const hull = context.createLinearGradient(-42, 0, 42, 0);
  hull.addColorStop(0, "#9bb4a8");
  hull.addColorStop(0.16, "#d2ddd4");
  hull.addColorStop(0.5, "#78978e");
  hull.addColorStop(1, "#314b49");
  context.fillStyle = hull;
  context.beginPath();
  context.ellipse(0, 0, 43, 16, 0, 0, Math.PI * 2);
  context.fill();
  context.shadowBlur = 0;

  context.fillStyle = "#183337";
  context.beginPath();
  context.ellipse(12, -2, 19, 11, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "rgba(180, 236, 211, 0.72)";
  context.lineWidth = 1.4;
  context.beginPath();
  context.ellipse(12, -2, 18, 10, 0, 0, Math.PI * 2);
  context.stroke();

  const lamp = context.createRadialGradient(41, -1, 1, 41, -1, 105);
  lamp.addColorStop(0, "rgba(190, 255, 217, 0.32)");
  lamp.addColorStop(1, "rgba(190, 255, 217, 0)");
  context.fillStyle = lamp;
  context.beginPath();
  context.moveTo(38, -5);
  context.lineTo(143, -33);
  context.lineTo(143, 31);
  context.lineTo(38, 5);
  context.closePath();
  context.fill();

  context.fillStyle = "#8edac1";
  context.fillRect(38, -3, 8, 6);

  context.fillStyle = "#506d67";
  context.beginPath();
  context.moveTo(-18, -13);
  context.lineTo(-3, -29);
  context.lineTo(9, -13);
  context.closePath();
  context.fill();

  context.fillStyle = "#2b4543";
  context.beginPath();
  context.moveTo(-15, 14);
  context.lineTo(-7, 31);
  context.lineTo(4, 14);
  context.closePath();
  context.fill();

  context.fillStyle = "#6ee0b7";
  context.beginPath();
  context.arc(-40, 0, 3.2 + Math.sin(time * 0.004) * 0.5, 0, Math.PI * 2);
  context.fill();

  context.restore();
}

function drawPointerGuide(time) {
  if (!pointer.active || !gameState.started || gameState.paused) {
    return;
  }
  context.save();
  context.translate(pointer.x, pointer.y);
  context.strokeStyle = pointer.thrust ? "rgba(155, 240, 202, 0.8)" : "rgba(155, 240, 202, 0.42)";
  context.lineWidth = 1;
  context.beginPath();
  context.arc(0, 0, pointer.thrust ? 10 : 7, 0, Math.PI * 2);
  context.moveTo(-15, 0);
  context.lineTo(-6, 0);
  context.moveTo(15, 0);
  context.lineTo(6, 0);
  context.moveTo(0, -15);
  context.lineTo(0, -6);
  context.moveTo(0, 15);
  context.lineTo(0, 6);
  context.stroke();
  context.restore();
}

function drawJellyfish(time) {
  for (const jelly of jellyfish) {
    const baseX = jelly.x * width + Math.sin(time * 0.00018 + jelly.phase) * 18;
    const baseY = jelly.y * height + Math.sin(time * jelly.speed + jelly.phase) * 18;
    context.save();
    context.translate(baseX, baseY);
    context.scale(clamp(width / 1050, 0.72, 1.1), clamp(width / 1050, 0.72, 1.1));
    const glow = context.createRadialGradient(0, 0, 1, 0, 0, jelly.size * 2.2);
    glow.addColorStop(0, "rgba(163, 230, 205, 0.25)");
    glow.addColorStop(1, "rgba(91, 188, 157, 0)");
    context.fillStyle = glow;
    context.fillRect(-jelly.size * 2.2, -jelly.size * 2.2, jelly.size * 4.4, jelly.size * 4.4);
    context.fillStyle = "rgba(172, 229, 207, 0.22)";
    context.beginPath();
    context.arc(0, 0, jelly.size, Math.PI, Math.PI * 2);
    context.lineTo(jelly.size, 5);
    context.quadraticCurveTo(jelly.size * 0.5, 11, 0, 5);
    context.quadraticCurveTo(-jelly.size * 0.5, 11, -jelly.size, 5);
    context.closePath();
    context.fill();
    context.strokeStyle = "rgba(163, 220, 201, 0.38)";
    context.lineWidth = 1;
    for (let tentacle = -1; tentacle <= 1; tentacle += 1) {
      context.beginPath();
      context.moveTo(tentacle * jelly.size * 0.55, 5);
      context.quadraticCurveTo(
        tentacle * jelly.size * 0.95 + Math.sin(time * 0.002 + jelly.phase) * 5,
        jelly.size * 0.9,
        tentacle * jelly.size * 0.45,
        jelly.size * 1.55,
      );
      context.stroke();
    }
    context.restore();
  }
}

function getWorldObjects(time) {
  const objects = [];
  for (const jelly of jellyfish) {
    objects.push({
      name: "JELLYFIELD",
      x: jelly.x * width + Math.sin(time * 0.00018 + jelly.phase) * 18,
      y: jelly.y * height + Math.sin(time * jelly.speed + jelly.phase) * 18,
      radius: jelly.size * 1.8,
      hazard: true,
    });
  }
  for (let rock = 0; rock < 28; rock += 1) {
    const x = (((rock * 83.3) % 103) / 103) * width;
    const y = height * (0.84 + ((rock * 7) % 13) / 100);
    const size = 2 + ((rock * 11) % 12);
    objects.push({ name: "ABYSSAL ROCK", x, y, radius: size * 1.45, hazard: true });
  }
  const ventX = width * 0.86;
  const ventY = height * 0.795;
  objects.push({ name: "THERMAL VENT", x: ventX, y: ventY - 12, radius: 28, hazard: true });
  objects.push({ name: "NODE I", x: width * 0.52, y: height * 0.625, radius: 72, hazard: false });
  objects.push({ name: "NODE II", x: width * 0.82, y: height * 0.66, radius: 72, hazard: false });
  return objects;
}

function updateInteractionDetector(time) {
  const craft = gameState.craft;
  if (!craft.x) return;
  const objects = getWorldObjects(time);
  let nearest = null;
  let nearestDistance = Infinity;
  for (const object of objects) {
    const distance = Math.hypot(craft.x - object.x, craft.y - object.y);
    if (distance < nearestDistance) {
      nearest = object;
      nearestDistance = distance;
    }
  }

  const detector = document.querySelector("#interaction-detector");
  const state = document.querySelector("#interaction-state");
  const objectLabel = document.querySelector("#interaction-object");
  detector.classList.remove("is-near", "is-contact");
  gameState.nearObject = nearest ? nearest.name : "NONE";

  const atEdge =
    craft.x <= 31 || craft.x >= width - 31 ||
    craft.y <= 36 || craft.y >= height - 43;
  if (atEdge) {
    detector.classList.add("is-contact");
    state.textContent = "BOUNDARY";
    objectLabel.textContent = "CANVAS EDGE";
  } else if (nearest && nearestDistance < (nearest.hazard ? nearest.radius + 18 : nearest.radius)) {
    detector.classList.add(nearestDistance < nearest.radius ? "is-contact" : "is-near");
    state.textContent = nearestDistance < nearest.radius ? "CONTACT" : "NEAR";
    objectLabel.textContent = nearest.name;
  } else if (nearest && nearestDistance < nearest.radius + 70) {
    detector.classList.add("is-near");
    state.textContent = "NEAR";
    objectLabel.textContent = nearest.name;
  } else {
    state.textContent = "CLEAR";
    objectLabel.textContent = "NO CONTACT";
  }

  if (nearest && nearest.hazard && nearestDistance < nearest.radius) {
    if (time - gameState.collisionCooldown > 900) {
      gameState.collisionCooldown = time;
      playCollision();
      gameState.hull = clamp(gameState.hull - 8, 0, 100);
      document.querySelector("#hull-value").textContent = `${gameState.hull}%`;
      craft.vx *= -0.35;
      craft.vy *= -0.35;
    }
  } else if (atEdge && time - gameState.collisionCooldown > 900) {
    gameState.collisionCooldown = time;
    playTone(58, 0.14, 0.06, "square", 38);
    gameState.hull = clamp(gameState.hull - 3, 0, 100);
    document.querySelector("#hull-value").textContent = `${gameState.hull}%`;
  }
  if (gameState.hull <= 0) {
    showFailure();
  }
}

function getBallastMetrics() {
  const tanks = Object.values(gameState.ballast);
  const average = tanks.reduce((total, level) => total + level, 0) / tanks.length;
  const maximum = Math.max(...tanks);
  const minimum = Math.min(...tanks);
  const imbalance = maximum - minimum;
  const lateralTrim = (gameState.ballast.alpha - gameState.ballast.gamma) * 0.0012;
  const buoyancy = (average - 50) * 0.018;
  return { average, imbalance, lateralTrim, buoyancy };
}

function updateBallastUi() {
  for (const tankName of ["alpha", "beta", "gamma"]) {
    const level = gameState.ballast[tankName];
    document.querySelector(`#ballast-${tankName}-value`).textContent = `${level}%`;
    document.querySelector(`#ballast-${tankName}-bar`).style.width = `${level}%`;
  }

  const selectedLevel = gameState.ballast[gameState.ballastSelected];
  document.querySelector("#ballast-level").value = String(selectedLevel);
  document.querySelector("#ballast-level-output").textContent = `${selectedLevel}%`;
  const names = { alpha: "ALPHA // CH-01", beta: "BETA // CH-02", gamma: "GAMMA // CH-03" };
  document.querySelector("#ballast-selected").textContent = names[gameState.ballastSelected];

  const { average, imbalance } = getBallastMetrics();
  const status = document.querySelector("#ballast-status");
  if (imbalance >= 60) {
    status.textContent = "CRITICAL IMBALANCE";
  } else if (imbalance >= 35) {
    status.textContent = "LIST DETECTED";
  } else if (average > 80) {
    status.textContent = "NEGATIVE BUOYANCY";
  } else if (average < 20) {
    status.textContent = "POSITIVE BUOYANCY";
  } else {
    status.textContent = "NEUTRAL TRIM";
  }
  if (typeof updateAutoclaveReadiness === "function") {
    updateAutoclaveReadiness();
  }
}

function updateGame(time) {
  if (!gameState.started || gameState.completed || gameState.paused || gameState.levelIntroActive) {
    return;
  }

  const delta = Math.min((time - gameState.lastTime) / 16.67, 2);
  gameState.lastTime = time;
  const craft = gameState.craft;
  const left = keys.has("ArrowLeft") || keys.has("a");
  const right = keys.has("ArrowRight") || keys.has("d");
  const up = keys.has("ArrowUp") || keys.has("w");
  const down = keys.has("ArrowDown") || keys.has("s");
  const focusing = keys.has("Shift");
  const ballast = getBallastMetrics();
  const handlingPenalty = clamp(ballast.imbalance / 260, 0, 0.28);
  const speed = (focusing ? 2.2 : 4.2) * (1 - handlingPenalty);

  let ax = (right ? 1 : 0) - (left ? 1 : 0);
  let ay = (down ? 1 : 0) - (up ? 1 : 0);
  if (pointer.thrust && pointer.active && !ax && !ay) {
    const pointerDx = pointer.x - craft.x;
    const pointerDy = pointer.y - craft.y;
    const pointerDistance = Math.hypot(pointerDx, pointerDy);
    if (pointerDistance > 8) {
      ax = pointerDx / pointerDistance;
      ay = pointerDy / pointerDistance;
    }
  }
  if (ax && ay) {
    ax *= 0.707;
    ay *= 0.707;
  }

  craft.vx += (ax * speed - craft.vx) * 0.14 * delta;
  craft.vy += (ay * speed - craft.vy) * 0.14 * delta;
  craft.vy += ballast.buoyancy * delta;
  craft.x = clamp(craft.x + craft.vx * delta, 28, width - 28);
  craft.y = clamp(craft.y + craft.vy * delta, 35, height - 42);
  craft.heading += ((craft.vx / speed) * 0.16 - craft.heading) * 0.12;
  craft.heading += (ballast.lateralTrim - craft.heading * 0.15) * 0.04 * delta;
  if (underwaterAudio.propulsion && underwaterAudio.context) {
    const thrustLevel = clamp(Math.hypot(craft.vx, craft.vy) / 5, 0, 1);
    underwaterAudio.propulsion.gain.gain.setTargetAtTime(
      underwaterAudio.muted ? 0 : thrustLevel * 0.018,
      underwaterAudio.context.currentTime,
      0.08,
    );
  }
  updateInteractionDetector(time);

  gameState.depth = Math.round(3500 + (craft.y / height) * 1320);
  gameState.externalPressure = Math.round(gameState.depth / 10);
  const crushDistance = craft.y - gameState.crushBand;
  const inCrushZone = crushDistance > -18 && crushDistance < 30;
  const criticalDepth = gameState.depth > 4620 || inCrushZone;
  const warningDepth = gameState.depth > 4300 || Math.abs(crushDistance) < 90;

  document.querySelector("#crush-depth-value").textContent = `${gameState.depth.toLocaleString()} M`;
  const crushLamp = document.querySelector("#crush-depth-lamp");
  crushLamp.className = criticalDepth ? "is-critical" : warningDepth ? "is-warning" : "";
  const pressureZone = document.querySelector("#pressure-zone-value");
  pressureZone.textContent = criticalDepth ? "CRUSH ZONE" : warningDepth ? "PRESSURE RISE" : "STABLE";
  pressureZone.style.color = criticalDepth ? "#d69a87" : warningDepth ? "#d3b968" : "";

  if (gameState.sonarDistance !== null) {
    const sonarMeters = Math.round(gameState.sonarDistance * 4);
    document.querySelector("#sonar-distance").textContent = sonarMeters < 1000 ? `${sonarMeters} M` : `${(sonarMeters / 1000).toFixed(1)} KM`;
    if (time - underwaterAudio.lastSonarAt > 2200 && sonarMeters < 900) {
      underwaterAudio.lastSonarAt = time;
      playSonar(sonarMeters);
    }
    const normalizedX = clamp((gameState.craft.x / width - 0.5) * 34, -34, 34);
    const normalizedY = clamp((gameState.craft.y / height - 0.5) * 34, -34, 34);
    document.querySelector("#sonar-blip").style.transform =
      `translate(calc(-50% + ${normalizedX}px), calc(-50% + ${normalizedY}px))`;
  }

  if ((criticalDepth || inCrushZone) && time - gameState.lastDamageAt > 1400) {
    gameState.hull = clamp(gameState.hull - (criticalDepth ? 10 : 5), 0, 100);
    gameState.lastDamageAt = time;
    document.querySelector("#hull-value").textContent = `${gameState.hull}%`;
  }

  const station = getStationTarget();
  const dx = station.x - craft.x;
  const dy = station.y - craft.y;
  const distance = Math.hypot(dx, dy);
  const progress = clamp(100 - (distance / (width * 0.48)) * 100, 0, 100);
  const objectiveProgress = document.querySelector("#objective-progress");
  objectiveProgress.style.width = `${progress}%`;

  if (distance < 72) {
    if (gameState.nodeStage === 1) {
      const wasConnected = gameState.nodeOneConnected;
      gameState.docked = true;
      gameState.nodeOneConnected = true;
      if (!wasConnected) {
        playDock();
      }
      document.querySelector("#objective-text").textContent = "Autoclave Node I linked";
      document.querySelector("#footer-status").textContent = "NODE I // DOCKED";
      document.querySelector(".system-status").lastChild.textContent = " NODE I LINKED";
      document.querySelector("#node-one-hud").classList.remove("is-active");
      document.querySelector("#node-one-hud").classList.add("is-complete");
      const consolePanel = document.querySelector("#autoclave-console");
      if (!wasConnected && !consolePanel.classList.contains("is-open")) {
        consolePanel.classList.add("is-open");
        consolePanel.setAttribute("aria-hidden", "false");
        document.querySelector("#console-status").textContent = "LINKED";
      }
    } else if (gameState.nodeStage === 2 && !gameState.nodeTwoConnected) {
      completeNodeTwo();
    }
  }

  if (time - gameState.lastDamageAt > 1000) {
    if (ballast.imbalance >= 60) {
      gameState.hull = clamp(gameState.hull - 5, 0, 100);
      gameState.lastDamageAt = time;
      document.querySelector("#hull-value").textContent = `${gameState.hull}%`;
    } else {
    for (const jelly of jellyfish) {
      const jellyX = jelly.x * width + Math.sin(time * 0.00018 + jelly.phase) * 18;
      const jellyY = jelly.y * height + Math.sin(time * jelly.speed + jelly.phase) * 18;
      if (Math.hypot(craft.x - jellyX, craft.y - jellyY) < 34) {
        gameState.hull = clamp(gameState.hull - 12, 0, 100);
        gameState.lastDamageAt = time;
        document.querySelector("#hull-value").textContent = `${gameState.hull}%`;
        break;
      }
    }
    }
  }
}

function render(time) {
  context.clearRect(0, 0, width, height);
  drawBackground(time);
  drawDistantTerrain();
  drawStation(time);
  drawSeafloor();
  drawThermalVent(time);
  drawNodeTwo(time);
  drawBioluminescence(time);
  drawJellyfish(time);
  drawMotes(time);
  drawEnvironmentalAnimations(time);
  updateGame(time);
  drawDepthGradient(time);
  drawSonarSweep(time);
  drawObjectMarkers(time);
  if (gameState.started) {
    drawSubmersible(time);
  }
  drawPointerGuide(time);
  drawVignette();
  animationFrame = window.requestAnimationFrame(render);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
animationFrame = window.requestAnimationFrame(render);

canvas.addEventListener("pointermove", (event) => {
  if (!gameState.started) {
    return;
  }
  const bounds = canvas.getBoundingClientRect();
  pointer.x = event.clientX - bounds.left;
  pointer.y = event.clientY - bounds.top;
  pointer.active = true;
});

canvas.addEventListener("pointerdown", (event) => {
  if (!gameState.started || gameState.paused) {
    return;
  }
  const bounds = canvas.getBoundingClientRect();
  pointer.x = event.clientX - bounds.left;
  pointer.y = event.clientY - bounds.top;
  pointer.active = true;
  pointer.thrust = true;
  if (gameState.nodeStage === 2) {
    const node = getStationTarget();
    if (Math.hypot(pointer.x - node.x, pointer.y - node.y) < 58) {
      completeNodeTwo();
      pointer.thrust = false;
    }
  }
  canvas.setPointerCapture?.(event.pointerId);
});

canvas.addEventListener("pointerup", () => {
  pointer.thrust = false;
});

canvas.addEventListener("pointercancel", () => {
  pointer.thrust = false;
  pointer.active = false;
});

canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
  pointer.thrust = false;
});

canvas.addEventListener("contextmenu", (event) => event.preventDefault());

window.addEventListener("pagehide", () => {
  window.cancelAnimationFrame(animationFrame);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && gameState.started && !gameState.paused && !gameState.completed && !gameState.failed) {
    togglePause();
  }
});

window.addEventListener("blur", () => {
  pointer.thrust = false;
  pointer.active = false;
  keys.clear();
});

const titleScreen = document.querySelector("#title-screen");
const playButton = document.querySelector("#play-button");
const instructionsButton = document.querySelector("#instructions-button");
const instructionsPanel = document.querySelector("#instructions-panel");
const instructionsClose = document.querySelector("#instructions-close");
const footerStatus = document.querySelector("#footer-status");
const playHud = document.querySelector("#play-hud");
const objectiveText = document.querySelector("#objective-text");
const hullValue = document.querySelector("#hull-value");
const levelIntro = document.querySelector("#level-intro");
const levelIntroClose = document.querySelector("#level-intro-close");
const audioToggle = document.querySelector("#audio-toggle");
const victoryOverlay = document.querySelector("#victory-overlay");
const failureOverlay = document.querySelector("#failure-overlay");

try {
  underwaterAudio.muted = localStorage.getItem("nauticlus-audio-muted") === "true";
} catch (_) {}

function syncAudioToggle() {
  audioToggle.classList.toggle("is-muted", underwaterAudio.muted);
  audioToggle.setAttribute("aria-pressed", String(!underwaterAudio.muted));
  audioToggle.setAttribute("aria-label", underwaterAudio.muted ? "Unmute underwater audio" : "Mute underwater audio");
  audioToggle.querySelector("b").textContent = underwaterAudio.muted ? "AUDIO OFF" : "AUDIO ON";
}

syncAudioToggle();

audioToggle.addEventListener("click", () => {
  initUnderwaterAudio();
  setAudioMuted(!underwaterAudio.muted);
  syncAudioToggle();
  if (!underwaterAudio.muted) {
    playTone(260, 0.09, 0.05, "sine", 390);
  }
});
const pauseOverlay = document.querySelector("#pause-overlay");
const restartButton = document.querySelector("#restart-button");

function closeInstructions() {
  instructionsPanel.classList.remove("is-open");
  instructionsPanel.setAttribute("aria-hidden", "true");
  instructionsButton.setAttribute("aria-expanded", "false");
}

instructionsButton.addEventListener("click", () => {
  playTone(260, 0.07, 0.035, "sine", 320);
  const isOpen = instructionsPanel.classList.toggle("is-open");
  instructionsPanel.setAttribute("aria-hidden", String(!isOpen));
  instructionsButton.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) {
    instructionsClose.focus();
  }
});

instructionsClose.addEventListener("click", () => {
  closeInstructions();
  instructionsButton.focus();
});

function togglePause() {
  if (gameState.completed || gameState.failed || gameState.levelIntroActive) {
    return;
  }
  gameState.paused = !gameState.paused;
  playTone(gameState.paused ? 110 : 260, 0.12, 0.05, "triangle", gameState.paused ? 82 : 180);
  pauseOverlay.classList.toggle("is-active", gameState.paused);
  pauseOverlay.setAttribute("aria-hidden", String(!gameState.paused));
  pointer.thrust = false;
  keys.clear();
  if (gameState.paused) {
    footerStatus.textContent = "EXPEDITION SUSPENDED";
  } else {
    footerStatus.textContent = gameState.completed ? "DOCKING SEQUENCE COMPLETE" : "DIVE SEQUENCE ACTIVE";
    gameState.lastTime = performance.now();
  }
}

restartButton.addEventListener("click", () => {
  playButton.click();
  pauseOverlay.classList.remove("is-active");
  pauseOverlay.setAttribute("aria-hidden", "true");
  victoryOverlay.classList.remove("is-active");
  victoryOverlay.setAttribute("aria-hidden", "true");
  failureOverlay.classList.remove("is-active");
  failureOverlay.setAttribute("aria-hidden", "true");
});

playButton.addEventListener("click", () => {
  initUnderwaterAudio();
  playTone(196, 0.14, 0.05, "sine", 260);
  closeInstructions();
  titleScreen.classList.add("is-leaving");
  playHud.classList.add("is-active");
  document.querySelector("#depth-system").classList.add("is-active");
  document.querySelector("#interaction-detector").classList.add("is-active");
  levelIntro.classList.add("is-open");
  levelIntro.setAttribute("aria-hidden", "false");
  gameState.levelIntroActive = true;
  gameState.started = true;
  gameState.failed = false;
  gameState.paused = false;
  pointer.active = false;
  pointer.thrust = false;
  pauseOverlay.classList.remove("is-active");
  pauseOverlay.setAttribute("aria-hidden", "true");
  gameState.completed = false;
  gameState.docked = false;
  gameState.nodeStage = 1;
  gameState.nodeOneConnected = false;
  gameState.nodeTwoConnected = false;
  gameState.trayLoaded = false;
  gameState.valves.clear();
  gameState.cycleRunning = false;
  gameState.ballast = { alpha: 25, beta: 25, gamma: 25 };
  gameState.ballastSelected = "alpha";
  gameState.hull = 100;
  gameState.collisionCooldown = 0;
  gameState.nearObject = "NONE";
  gameState.depth = 4820;
  gameState.externalPressure = 482;
  gameState.sonarDistance = null;
  gameState.lastTime = performance.now();
  resetCraft();
  document.querySelector("#autoclave-console").classList.remove("is-open");
  document.querySelector("#autoclave-console").setAttribute("aria-hidden", "true");
  document.querySelector("#console-status").textContent = "OFFLINE";
  document.querySelectorAll(".tray-rack span").forEach((slot) => slot.classList.remove("loaded"));
  document.querySelectorAll(".tray-rack span").forEach((slot) => slot.classList.remove("loaded", "processed", "failed"));
  document.querySelectorAll(".tray-rack span i").forEach((fill) => { fill.style.height = "0"; });
  gameState.traySlots = [
    { state: "empty", progress: 0 },
    { state: "empty", progress: 0 },
    { state: "empty", progress: 0 },
    { state: "empty", progress: 0 },
  ];
  updateTrayStatus();
  document.querySelectorAll(".valves button").forEach((valve) => valve.classList.remove("is-open"));
  document.querySelector("#load-tray").disabled = false;
  document.querySelector("#initiate-cycle").disabled = true;
  setGaugePressure(0);
  setGaugeTemperature(4);
  setInstrumentProgram(0, "STANDBY");
  instrumentTimer.textContent = "00:00";
  setInstrumentStatus("STANDBY", "idle");
  pressureTarget.value = "11.1";
  pressureTargetOutput.textContent = "11.1 BAR";
  temperatureTarget.value = "121";
  temperatureTargetOutput.textContent = "121°C";
  cycleSpeed.value = "1";
  cycleSpeedOutput.textContent = "1.0×";
  pressureTarget.disabled = false;
  temperatureTarget.disabled = false;
  cycleSpeed.disabled = false;
  document.querySelector("#ballast-level").disabled = false;
  document.querySelector("#ballast-purge").disabled = false;
  document.querySelectorAll(".ballast-tank").forEach((tank) => { tank.disabled = false; });
  document.querySelector("#ballast-level").disabled = false;
  document.querySelector("#ballast-purge").disabled = false;
  document.querySelectorAll(".ballast-tank").forEach((tank) => { tank.disabled = false; });
  gameState.pressureTarget = 11.1;
  gameState.temperatureTarget = 121;
  gameState.cycleSpeed = 1;
  document.querySelector("#objective-progress").style.width = "0%";
  document.querySelector("#cycle-percent").textContent = "0%";
  document.querySelector("#cycle-progress").style.width = "0%";
  document.querySelector("#initiate-cycle").querySelector("b").textContent = "AUTOCLAVE CYCLE";
  document.querySelectorAll(".chamber-card i").forEach((status, index) => {
    status.classList.remove("ready");
    status.textContent = ["EMPTY", "SEALED", "ISOLATED"][index];
  });
  document.querySelector("#node-one-hud").className = "node-hud-item is-active";
  document.querySelector("#node-two-hud").className = "node-hud-item";
  document.querySelector("#node-two-marker").className = "node-marker";
  document.querySelector(".route-line").className = "route-line";
  document.querySelectorAll(".ballast-tank").forEach((tank) => {
    tank.classList.toggle("is-selected", tank.dataset.tank === "alpha");
  });
  updateBallastUi();
  objectiveText.textContent = "Dock at the Autoclave";
  hullValue.textContent = "100%";
  document.querySelector("#crush-depth-value").textContent = "4,820 M";
  document.querySelector("#crush-depth-lamp").className = "";
  document.querySelector("#pressure-zone-value").textContent = "STABLE";
  document.querySelector("#pressure-zone-value").style.color = "";
  document.querySelector("#sonar-distance").textContent = "---";
  const detector = document.querySelector("#interaction-detector");
  detector.className = "interaction-detector";
  detector.classList.add("is-active");
  document.querySelector("#interaction-state").textContent = "CLEAR";
  document.querySelector("#interaction-object").textContent = "NO CONTACT";
  footerStatus.textContent = "DIVE SEQUENCE ACTIVE";
  document.querySelector(".system-status").lastChild.textContent = " DESCENT ACTIVE";
  victoryOverlay.classList.remove("is-active");
  victoryOverlay.setAttribute("aria-hidden", "true");
  failureOverlay.classList.remove("is-active");
  failureOverlay.setAttribute("aria-hidden", "true");
});

levelIntroClose.addEventListener("click", () => {
  levelIntro.classList.remove("is-open");
  levelIntro.setAttribute("aria-hidden", "true");
  gameState.levelIntroActive = false;
  gameState.lastTime = performance.now();
  levelIntroClose.blur();
});

document.querySelector("#node-two-hud").addEventListener("click", () => {
  completeNodeTwo();
});

document.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Shift", "w", "a", "s", "d"].includes(key)) {
    keys.add(key);
  }
  if (event.repeat) {
    return;
  }
  if (event.key === "Escape" || key === "p") {
    if (instructionsPanel.classList.contains("is-open")) {
      closeInstructions();
      instructionsButton.focus();
      return;
    }
    if (autoclaveConsole.classList.contains("is-open") && event.key === "Escape") {
      autoclaveConsole.classList.remove("is-open");
      autoclaveConsole.setAttribute("aria-hidden", "true");
      return;
    }
    if (gameState.started) {
      togglePause();
    }
  }
  if (key === "h" && gameState.started) {
    const isOpen = instructionsPanel.classList.toggle("is-open");
    instructionsPanel.setAttribute("aria-hidden", String(!isOpen));
    instructionsButton.setAttribute("aria-expanded", String(isOpen));
  }
  if (key === "r" && gameState.started) {
    playButton.click();
  }
  if (key === "c" && gameState.docked) {
    autoclaveConsole.classList.toggle("is-open");
    autoclaveConsole.setAttribute("aria-hidden", String(!autoclaveConsole.classList.contains("is-open")));
  }
  if (key === "t" && autoclaveConsole.classList.contains("is-open")) {
    loadTrayButton.click();
  }
  if (key === "i" && autoclaveConsole.classList.contains("is-open")) {
    initiateButton.click();
  }
  if (["1", "2", "3"].includes(key) && autoclaveConsole.classList.contains("is-open")) {
    if (event.altKey) {
      document.querySelector(`.valves [data-valve="${key}"]`)?.click();
    } else {
      document.querySelector(`.chamber-card[data-chamber="${["alpha", "beta", "gamma"][Number(key) - 1]}"]`)?.click();
    }
  }
});

document.addEventListener("keyup", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});

document.querySelectorAll("[data-restart]").forEach((button) => {
  button.addEventListener("click", () => playButton.click());
});

document.querySelectorAll(".touch-controls button").forEach((button) => {
  const key = button.dataset.key;
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture?.(event.pointerId);
    keys.add(key);
  });
  const release = () => keys.delete(key);
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
});

const autoclaveConsole = document.querySelector("#autoclave-console");
const loadTrayButton = document.querySelector("#load-tray");
const initiateButton = document.querySelector("#initiate-cycle");
const pressureValue = document.querySelector("#pressure-value");
const temperatureValue = document.querySelector("#temperature-value");
const centralGauge = document.querySelector("#central-gauge");
const gaugeNeedle = document.querySelector("#gauge-needle");
const pressureState = document.querySelector("#pressure-state");
const temperatureProgress = document.querySelector("#temperature-progress");
const temperatureState = document.querySelector("#temperature-state");
const instrumentPressure = document.querySelector("#instrument-pressure");
const instrumentProgram = document.querySelector("#instrument-program");
const instrumentTimer = document.querySelector("#instrument-timer");
const instrumentStatus = document.querySelector("#instrument-status");
const pressureLamp = document.querySelector("#pressure-lamp");
const programLamp = document.querySelector("#program-lamp");
const timerLamp = document.querySelector("#timer-lamp");
const statusLamp = document.querySelector("#status-lamp");
const pressureTarget = document.querySelector("#pressure-target");
const pressureTargetOutput = document.querySelector("#pressure-target-output");
const temperatureTarget = document.querySelector("#temperature-target");
const temperatureTargetOutput = document.querySelector("#temperature-target-output");
const cycleSpeed = document.querySelector("#cycle-speed");
const cycleSpeedOutput = document.querySelector("#cycle-speed-output");

pressureTarget.addEventListener("input", () => {
  const value = Number.parseFloat(pressureTarget.value);
  gameState.pressureTarget = value;
  pressureTargetOutput.textContent = `${value.toFixed(1)} BAR`;
  if (!gameState.cycleRunning) {
    setGaugePressure(value);
  }
});

temperatureTarget.addEventListener("input", () => {
  const value = Number.parseInt(temperatureTarget.value, 10);
  gameState.temperatureTarget = value;
  temperatureTargetOutput.textContent = `${value}°C`;
  if (!gameState.cycleRunning) {
    setGaugeTemperature(value);
  }
});

cycleSpeed.addEventListener("input", () => {
  const value = Number.parseFloat(cycleSpeed.value);
  gameState.cycleSpeed = value;
  cycleSpeedOutput.textContent = `${value.toFixed(1)}×`;
});

function setGaugePressure(bar) {
  const pressure = clamp(bar, 0, 15);
  const needleAngle = -135 + (pressure / 15) * 270;
  centralGauge.setAttribute("aria-valuenow", pressure.toFixed(1));
  gaugeNeedle.style.transform = `rotate(${needleAngle}deg)`;
  pressureValue.textContent = pressure.toFixed(1);
  instrumentPressure.textContent = `${pressure.toFixed(1)} BAR`;
  centralGauge.classList.remove("is-warning", "is-critical");
  pressureLamp.className = "";

  if (pressure < 4) {
    pressureState.textContent = "STANDBY";
    pressureLamp.classList.remove("is-warning", "is-critical");
  } else if (pressure < 11) {
    pressureState.textContent = "BUILDING";
    pressureLamp.classList.add("is-warning");
  } else if (pressure < 14) {
    centralGauge.classList.add("is-warning");
    pressureState.textContent = "NOMINAL";
    pressureLamp.classList.add("is-online");
  } else {
    centralGauge.classList.add("is-critical");
    pressureState.textContent = "OVER LIMIT";
    pressureLamp.classList.add("is-critical");
  }
}

function formatCycleTimer(percent, speed) {
  const totalSeconds = Math.max(1, Math.round(100 / Math.max(1, speed)));
  const elapsedSeconds = Math.round(totalSeconds * percent / 100);
  const remainingSeconds = Math.max(0, totalSeconds - elapsedSeconds);
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function setInstrumentProgram(percent, status) {
  const programNumber = percent < 29 ? "P-01" : percent < 68 ? "P-02" : percent < 100 ? "P-03" : "P-04";
  const programLabel =
    percent < 29 ? "PRESSURIZE" :
    percent < 68 ? "HEATING" :
    percent < 100 ? "STERILIZE" :
    status;
  instrumentProgram.textContent = `${programNumber} ${programLabel}`;
  programLamp.className = percent >= 100 ? "is-online" : "is-warning";
  instrumentTimer.textContent = formatCycleTimer(percent, gameState.cycleSpeed);
}

function setInstrumentStatus(status, state = "idle") {
  instrumentStatus.textContent = status;
  statusLamp.className =
    state === "online" ? "is-online" :
    state === "warning" ? "is-warning" :
    state === "critical" ? "is-critical" : "";
  timerLamp.className =
    state === "online" ? "is-online" :
    state === "warning" ? "is-warning" :
    state === "critical" ? "is-critical" : "";
}

function setGaugeTemperature(celsius) {
  const temperature = clamp(celsius, 4, 121);
  temperatureValue.textContent = `${Math.round(temperature)}°C`;
  temperatureProgress.style.width = `${clamp(((temperature - 4) / 117) * 100, 3, 100)}%`;
  temperatureProgress.style.background = temperature > 105 ? "#d3b368" : "#7ecdaa";
  temperatureState.textContent =
    temperature < 30 ? "AMBIENT" :
    temperature < 80 ? "WARMING" :
    temperature < 115 ? "HEATING" :
    "STERILIZATION";
}

document.querySelectorAll(".chamber-card").forEach((card) => {
  card.addEventListener("click", () => {
    if (!gameState.docked) {
      return;
    }
    document.querySelectorAll(".chamber-card").forEach((item) => item.classList.remove("is-active"));
    card.classList.add("is-active");
    gameState.selectedChamber = card.dataset.chamber;
    gameState.ballastSelected = card.dataset.chamber;
    document.querySelectorAll(".ballast-tank").forEach((tank) => {
      tank.classList.toggle("is-selected", tank.dataset.tank === gameState.ballastSelected);
    });
    updateBallastUi();
  });
});

document.querySelectorAll(".ballast-tank").forEach((tank) => {
  tank.addEventListener("click", () => {
    if (gameState.cycleRunning) return;
    gameState.ballastSelected = tank.dataset.tank;
    document.querySelectorAll(".ballast-tank").forEach((item) => item.classList.toggle("is-selected", item === tank));
    updateBallastUi();
  });
});

document.querySelector("#ballast-level").addEventListener("input", (event) => {
  if (gameState.cycleRunning) return;
  const level = Number.parseInt(event.target.value, 10);
  gameState.ballast[gameState.ballastSelected] = level;
  updateBallastUi();
});

document.querySelector("#ballast-purge").addEventListener("click", () => {
  if (gameState.cycleRunning) return;
  gameState.ballast[gameState.ballastSelected] = 0;
  updateBallastUi();
});

loadTrayButton.addEventListener("click", () => {
  if (!gameState.docked || gameState.trayLoaded) {
    return;
  }
  playTone(145, 0.16, 0.055, "triangle", 90);
  gameState.trayLoaded = true;
  document.querySelectorAll(".tray-rack span").forEach((slot, index) => {
    window.setTimeout(() => {
      slot.classList.add("loaded");
      gameState.traySlots[index].state = "loaded";
      updateTrayStatus();
    }, index * 90);
  });
  loadTrayButton.textContent = "CORE SAMPLE LOADED";
  loadTrayButton.disabled = true;
  updateAutoclaveReadiness();
});

document.querySelectorAll(".valves button").forEach((valve) => {
  valve.addEventListener("click", () => {
    playValve();
    if (!gameState.docked) {
      return;
    }
    const valveId = valve.dataset.valve;
    if (gameState.valves.has(valveId)) {
      gameState.valves.delete(valveId);
      valve.classList.remove("is-open");
    } else {
      gameState.valves.add(valveId);
      valve.classList.add("is-open");
    }
    const pressure = gameState.valves.size * 3.7;
    pressureValue.textContent = `${pressure.toFixed(1)} BAR`;
    setGaugePressure(pressure);
    updateAutoclaveReadiness();
  });
});

function updateTrayStatus() {
  const loaded = gameState.traySlots.filter((slot) => slot.state !== "empty").length;
  const processed = gameState.traySlots.filter((slot) => slot.state === "processed").length;
  const failed = gameState.traySlots.filter((slot) => slot.state === "failed").length;
  const trayStatus = document.querySelector("#tray-status");
  if (processed === 4) {
    trayStatus.querySelector("span").textContent = "STERILIZATION COMPLETE";
  } else if (failed > 0) {
    trayStatus.querySelector("span").textContent = "VALIDATION FAILED";
  } else if (loaded === 4) {
    trayStatus.querySelector("span").textContent = "PROCESSING 4 SAMPLES";
  } else if (loaded > 0) {
    trayStatus.querySelector("span").textContent = "LOADING CORE SAMPLES";
  } else {
    trayStatus.querySelector("span").textContent = "TRAY EMPTY";
  }
  trayStatus.querySelector("b").textContent = `${processed || loaded} / 4`;
}

function updateTrayProgress(percent) {
  document.querySelectorAll(".tray-rack span").forEach((slot, index) => {
    const slotOffset = index * 3;
    const slotProgress = clamp(percent - slotOffset, 0, 100);
    gameState.traySlots[index].progress = slotProgress;
    slot.querySelector("i").style.height = `${slotProgress}%`;
  });
  updateTrayStatus();
}

function updateAutoclaveReadiness() {
  const ballast = getBallastMetrics();
  const ready = gameState.trayLoaded && gameState.valves.size === 3 && ballast.imbalance < 60;
  initiateButton.disabled = !ready;
  document.querySelector("#console-status").textContent =
    ballast.imbalance >= 60 ? "UNSTABLE" : ready ? "READY" : "LINKED";
  if (ballast.imbalance >= 60) {
    setInstrumentStatus("UNSTABLE", "critical");
  } else if (ready) {
    setInstrumentStatus("READY", "online");
  } else {
    setInstrumentStatus("LINKED", "warning");
  }
  if (ready) {
    setGaugeTemperature(gameState.temperatureTarget);
  } else if (gameState.trayLoaded) {
    setGaugeTemperature(28);
  } else {
    setGaugeTemperature(4);
  }
}

initiateButton.addEventListener("click", () => {
  if (initiateButton.disabled || gameState.cycleRunning) {
    return;
  }
  gameState.cycleRunning = true;
  pressureTarget.disabled = true;
  temperatureTarget.disabled = true;
  cycleSpeed.disabled = true;
  document.querySelector("#ballast-level").disabled = true;
  document.querySelector("#ballast-purge").disabled = true;
  document.querySelectorAll(".ballast-tank").forEach((tank) => { tank.disabled = true; });
  setInstrumentStatus("RUNNING", "online");
  setInstrumentProgram(0, "START");
  autoclaveConsole.classList.remove("is-open");
  autoclaveConsole.setAttribute("aria-hidden", "true");
  const overlay = document.querySelector("#cycle-overlay");
  const cycleLabel = document.querySelector("#cycle-label");
  const cyclePercent = document.querySelector("#cycle-percent");
  const cycleProgress = document.querySelector("#cycle-progress");
  overlay.classList.add("is-active");
  overlay.setAttribute("aria-hidden", "false");

  const stages = [
    ["PRESSURIZING CHAMBER", 28],
    ["STABILIZING CORE TEMPERATURE", 67],
    ["STERILIZATION COMPLETE", 100],
  ];
  let stageIndex = 0;
  cycleLabel.textContent = stages[0][0];
  const cycleTimer = window.setInterval(() => {
    const [label, target] = stages[Math.min(stageIndex, stages.length - 1)];
    const current = Number.parseInt(cyclePercent.textContent, 10) || 0;
    const next = Math.min(target, current + Math.ceil(gameState.cycleSpeed));
    cyclePercent.textContent = `${next}%`;
    cycleProgress.style.width = `${next}%`;
    cycleLabel.textContent = label;
    setGaugePressure(gameState.pressureTarget * (0.7 + (next * 0.3) / 100));
    setGaugeTemperature(4 + ((gameState.temperatureTarget - 4) * next) / 100);
    setInstrumentProgram(next, "RUNNING");
    updateTrayProgress(next);

    if (next >= target) {
      stageIndex += 1;
    }
    if (stageIndex >= stages.length) {
      window.clearInterval(cycleTimer);
      window.setTimeout(() => {
        overlay.classList.remove("is-active");
        overlay.setAttribute("aria-hidden", "true");
        autoclaveConsole.classList.add("is-open");
        autoclaveConsole.setAttribute("aria-hidden", "false");
        const validSterilization =
          gameState.pressureTarget >= 11 &&
          gameState.pressureTarget <= 13.5 &&
          gameState.temperatureTarget >= 100 &&
          getBallastMetrics().imbalance < 60;
        document.querySelector("#console-status").textContent = validSterilization ? "COMPLETE" : "VALIDATION FAILED";
        setInstrumentStatus(validSterilization ? "COMPLETE" : "FAILED", validSterilization ? "online" : "critical");
        setInstrumentProgram(100, validSterilization ? "COMPLETE" : "FAILED");
        if (validSterilization) {
          playCycleComplete();
        } else {
          playTone(92, 0.38, 0.11, "square", 55);
        }
        initiateButton.disabled = true;
        initiateButton.querySelector("b").textContent =
          validSterilization ? "CYCLE COMPLETE" : "VALIDATION FAILED";
        pressureTarget.disabled = false;
        temperatureTarget.disabled = false;
        cycleSpeed.disabled = false;
        document.querySelectorAll(".chamber-card").forEach((card) => {
          card.querySelector("i").textContent =
            card.dataset.chamber === gameState.selectedChamber
              ? validSterilization ? "PROCESSED" : "REJECTED"
              : "SEALED";
          if (validSterilization && card.dataset.chamber === gameState.selectedChamber) {
            card.querySelector("i").classList.add("ready");
          }
        });
        document.querySelectorAll(".tray-rack span").forEach((slot, index) => {
          slot.classList.remove("loaded", "processed", "failed");
          slot.classList.add(validSterilization ? "processed" : "failed");
          gameState.traySlots[index].state = validSterilization ? "processed" : "failed";
          slot.querySelector("i").style.height = "100%";
        });
        updateTrayStatus();
        if (validSterilization) {
          gameState.nodeStage = 2;
          gameState.completed = false;
          objectiveText.textContent = "Proceed to Node II";
          footerStatus.textContent = "NODE I COMPLETE // ROUTE NODE II";
          document.querySelector(".system-status").lastChild.textContent = " CYCLE COMPLETE";
          document.querySelector("#node-one-hud").classList.add("is-complete");
          document.querySelector("#node-two-hud").classList.add("is-active");
          document.querySelector(".route-line").classList.add("is-active");
          document.querySelector("#node-two-marker").classList.remove("is-complete");
          autoclaveConsole.classList.remove("is-open");
          autoclaveConsole.setAttribute("aria-hidden", "true");
        } else {
          objectiveText.textContent = "Sterilization parameters failed";
          footerStatus.textContent = "RECALIBRATE CHAMBER";
          document.querySelector(".system-status").lastChild.textContent = " VALIDATION FAILED";
        }
      }, 900);
    }
  }, 40);
});

updateBallastUi();
