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

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

  width = bounds.width;
  height = bounds.height;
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

function render(time) {
  context.clearRect(0, 0, width, height);
  drawBackground(time);
  drawDistantTerrain();
  drawStation(time);
  drawSeafloor();
  drawThermalVent(time);
  drawBioluminescence(time);
  drawMotes(time);
  drawVignette();
  animationFrame = window.requestAnimationFrame(render);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
animationFrame = window.requestAnimationFrame(render);

window.addEventListener("pagehide", () => {
  window.cancelAnimationFrame(animationFrame);
});

const titleScreen = document.querySelector("#title-screen");
const playButton = document.querySelector("#play-button");
const instructionsButton = document.querySelector("#instructions-button");
const instructionsPanel = document.querySelector("#instructions-panel");
const instructionsClose = document.querySelector("#instructions-close");
const footerStatus = document.querySelector("#footer-status");

function closeInstructions() {
  instructionsPanel.classList.remove("is-open");
  instructionsPanel.setAttribute("aria-hidden", "true");
  instructionsButton.setAttribute("aria-expanded", "false");
}

instructionsButton.addEventListener("click", () => {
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

playButton.addEventListener("click", () => {
  closeInstructions();
  titleScreen.classList.add("is-leaving");
  footerStatus.textContent = "DIVE SEQUENCE ACTIVE";
  document.querySelector(".system-status").lastChild.textContent = " DESCENT ACTIVE";
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeInstructions();
  }
});
