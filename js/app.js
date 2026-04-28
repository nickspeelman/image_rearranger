const CONFIG = {
  sourcePath: "assets/source.jpg",
  targetPath: "assets/target.jpg",

  canvasSize: 512,

  // Higher = better detail but slower matching.
  // 32 gives 1024 tiles, which is a good POC size.
  gridCols: 128,
  gridRows: 128,

  animationMs: 3000
};

const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const startBtn = document.getElementById("startBtn");
const resetBtn = document.getElementById("resetBtn");
const statusEl = document.getElementById("status");

canvas.width = CONFIG.canvasSize;
canvas.height = CONFIG.canvasSize;

let sourceImage;
let targetImage;
let tiles = [];
let animationFrameId = null;

startBtn.disabled = true;
resetBtn.disabled = true;

init();

async function init() {
  try {
    [sourceImage, targetImage] = await Promise.all([
      loadImage(CONFIG.sourcePath),
      loadImage(CONFIG.targetPath)
    ]);

    prepareTiles();
    drawSourceLayout();

    statusEl.textContent = "Images loaded. Ready.";
    startBtn.disabled = false;
    resetBtn.disabled = false;
  } catch (err) {
    console.error(err);
    statusEl.textContent = "Could not load images. Check your /assets paths.";
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = reject;

    img.src = src;
  });
}

function prepareTiles() {
  const {
    canvasSize,
    gridCols,
    gridRows
  } = CONFIG;

  const tileW = canvasSize / gridCols;
  const tileH = canvasSize / gridRows;

  const sourceCanvas = makeNormalizedCanvas(sourceImage);
  const targetCanvas = makeNormalizedCanvas(targetImage);

  const sourceCtx = sourceCanvas.getContext("2d");
  const targetCtx = targetCanvas.getContext("2d");

  const sourceTiles = [];
  const targetCells = [];

  for (let row = 0; row < gridRows; row++) {
    for (let col = 0; col < gridCols; col++) {
      const x = col * tileW;
      const y = row * tileH;

      sourceTiles.push({
        id: sourceTiles.length,
        sx: x,
        sy: y,
        startX: x,
        startY: y,
        currentX: x,
        currentY: y,
        color: getAverageColor(sourceCtx, x, y, tileW, tileH),
        assigned: false
      });

      targetCells.push({
        x,
        y,
        color: getAverageColor(targetCtx, x, y, tileW, tileH)
      });
    }
  }

  tiles = matchSourceTilesToTargetCells(sourceTiles, targetCells);
}

function makeNormalizedCanvas(img) {
  const offscreen = document.createElement("canvas");
  offscreen.width = CONFIG.canvasSize;
  offscreen.height = CONFIG.canvasSize;

  const offCtx = offscreen.getContext("2d");

  offCtx.drawImage(img, 0, 0, CONFIG.canvasSize, CONFIG.canvasSize);

  return offscreen;
}

function getAverageColor(ctx, x, y, w, h) {
  const data = ctx.getImageData(
    Math.floor(x),
    Math.floor(y),
    Math.ceil(w),
    Math.ceil(h)
  ).data;

  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    count++;
  }

  return {
    r: r / count,
    g: g / count,
    b: b / count
  };
}

function matchSourceTilesToTargetCells(sourceTiles, targetCells) {
  const matched = [];

  for (const target of targetCells) {
    let bestTile = null;
    let bestDistance = Infinity;

    for (const tile of sourceTiles) {
      if (tile.assigned) continue;

      const distance = colorDistance(tile.color, target.color);

      if (distance < bestDistance) {
        bestDistance = distance;
        bestTile = tile;
      }
    }

    bestTile.assigned = true;
    bestTile.targetX = target.x;
    bestTile.targetY = target.y;

    matched.push(bestTile);
  }

  return matched;
}

function colorDistance(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;

  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function drawSourceLayout() {
  cancelAnimation();

  for (const tile of tiles) {
    tile.currentX = tile.startX;
    tile.currentY = tile.startY;
  }

  drawTiles();
}

function drawTiles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const tileW = CONFIG.canvasSize / CONFIG.gridCols;
  const tileH = CONFIG.canvasSize / CONFIG.gridRows;

  for (const tile of tiles) {
    ctx.drawImage(
      sourceImage,
      tile.sx,
      tile.sy,
      tileW,
      tileH,
      tile.currentX,
      tile.currentY,
      tileW,
      tileH
    );
  }
}

function animateToTargetLayout() {
  cancelAnimation();

  const startTime = performance.now();

  function frame(now) {
    const elapsed = now - startTime;
    const rawProgress = Math.min(elapsed / CONFIG.animationMs, 1);
    const eased = easeInOutCubic(rawProgress);

    for (const tile of tiles) {
      tile.currentX = lerp(tile.startX, tile.targetX, eased);
      tile.currentY = lerp(tile.startY, tile.targetY, eased);
    }

    drawTiles();

    if (rawProgress < 1) {
      animationFrameId = requestAnimationFrame(frame);
    } else {
      statusEl.textContent = "Done. Source tiles rearranged into target-like layout.";
    }
  }

  statusEl.textContent = "Rearranging…";
  animationFrameId = requestAnimationFrame(frame);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function cancelAnimation() {
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
}

startBtn.addEventListener("click", animateToTargetLayout);

resetBtn.addEventListener("click", () => {
  statusEl.textContent = "Reset.";
  drawSourceLayout();
});