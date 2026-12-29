const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");

const particles = Array.from({ length: 44 }, (_, index) => ({
  x: (index * 73.7) % 1,
  y: (index * 41.3) % 1,
  radius: 0.7 + ((index * 17) % 12) / 10,
  drift: 0.12 + ((index * 11) % 10) / 100,
  phase: index * 0.8,
}));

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

function drawScene(time) {
  const seconds = time / 1000;
  context.clearRect(0, 0, width, height);

  const glow = context.createRadialGradient(
    width * 0.5,
    height * 0.46,
    0,
    width * 0.5,
    height * 0.46,
    Math.max(width, height) * 0.72,
  );
  glow.addColorStop(0, "#10313a");
  glow.addColorStop(1, "#07171e");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "rgba(102, 190, 180, 0.07)";
  context.lineWidth = 1;
  const gridSize = 48;
  for (let x = (width % gridSize) / 2; x < width; x += gridSize) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = (height % gridSize) / 2; y < height; y += gridSize) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  particles.forEach((particle) => {
    const x = particle.x * width + Math.sin(seconds * particle.drift + particle.phase) * 9;
    const y = ((particle.y * height - seconds * particle.drift * 8) % height + height) % height;
    const shimmer = 0.28 + (Math.sin(seconds * 1.3 + particle.phase) + 1) * 0.2;

    context.beginPath();
    context.arc(x, y, particle.radius, 0, Math.PI * 2);
    context.fillStyle = `rgba(133, 225, 209, ${shimmer})`;
    context.fill();
  });

  animationFrame = window.requestAnimationFrame(drawScene);
}

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
animationFrame = window.requestAnimationFrame(drawScene);

window.addEventListener("pagehide", () => {
  window.cancelAnimationFrame(animationFrame);
});
