const MIN_POS = 10;
const MAX_POS = 90;
const CAM_MIN = 0.2;
const CAM_MAX = 0.8;
const FILTER_MIN_CUTOFF = 1.4;
const FILTER_BETA = 18.0;
const FOLLOW_SPEED = 32;
const MIN_WEIGHT = 200;
const MAX_WEIGHT = 850;
const DOMINANT_ENTER = 56;
const DOMINANT_EXIT = 52;

const grid = document.querySelector(".grid");
const cells = [...document.querySelectorAll(".cell")].slice(0, 4).map((el) => ({
  el,
  glyph: el.querySelector(".glyph"),
  lastWeight: -1,
  isDominant: false
}));

class OneEuroFilter {
  constructor(minCutoff = 1.4, beta = 18.0, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(x, timestampMs) {
    if (this.tPrev === null) {
      this.xPrev = x;
      this.tPrev = timestampMs;
      return x;
    }

    const dt = Math.max((timestampMs - this.tPrev) / 1000, 1e-4);
    this.tPrev = timestampMs;

    const dx = (x - this.xPrev) / dt;
    const aD = this.alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;

    this.xPrev = xHat;
    this.dxPrev = dxHat;
    return xHat;
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }
}

const clamp = (val, min, max) => Math.min(Math.max(val, min), max);
const mapRange = (val, inMin, inMax, outMin, outMax) =>
  outMin + ((clamp(val, inMin, inMax) - inMin) / (inMax - inMin)) * (outMax - outMin);

function createElement(tag, styles, props = {}) {
  const el = Object.assign(document.createElement(tag), props);
  Object.assign(el.style, styles);
  return el;
}

function createCameraPreview() {
  const wrapper = createElement("div", {
    position: "fixed",
    bottom: "16px",
    left: "16px",
    width: "240px",
    aspectRatio: "4 / 3",
    background: "#000",
    overflow: "hidden",
    zIndex: "9999"
  });

  const video = createElement(
    "video",
    { width: "100%", height: "100%", objectFit: "cover", transform: "scaleX(-1)" },
    { autoplay: true, playsInline: true, muted: true }
  );

  const dot = createElement("div", {
    position: "absolute",
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    background: "#ff2a2a",
    transform: "translate(-50%, -50%)",
    pointerEvents: "none",
    willChange: "left, top",
    display: "none"
  });

  wrapper.append(video, dot);
  document.body.appendChild(wrapper);
  return { wrapper, video, dot };
}

function updateFingerDot(wrapper, video, dot, normX, normY) {
  const boxW = wrapper.clientWidth;
  const boxH = wrapper.clientHeight;
  const vidW = video.videoWidth || 640;
  const vidH = video.videoHeight || 480;

  const scale = Math.max(boxW / vidW, boxH / vidH);
  const renderedW = vidW * scale;
  const renderedH = vidH * scale;
  const offsetX = (boxW - renderedW) / 2;
  const offsetY = (boxH - renderedH) / 2;

  dot.style.left = `${(offsetX + normX * renderedW).toFixed(1)}px`;
  dot.style.top = `${(offsetY + normY * renderedH).toFixed(1)}px`;
  dot.style.display = "block";
}

function getGridPercentages(isTracking, currentX, currentY) {
  if (isTracking) return { xPct: currentX, yPct: currentY };

  const styles = getComputedStyle(grid);
  const [c1 = 0, c2 = 0] = styles.gridTemplateColumns.split(" ").map(parseFloat);
  const [r1 = 0, r2 = 0] = styles.gridTemplateRows.split(" ").map(parseFloat);

  if (c1 + c2 > 0 && r1 + r2 > 0) {
    return {
      xPct: (c1 / (c1 + c2)) * 100,
      yPct: (r1 / (r1 + r2)) * 100
    };
  }

  return { xPct: 76, yPct: 76 };
}

function updateCells(isTracking, currentX, currentY) {
  const { xPct, yPct } = getGridPercentages(isTracking, currentX, currentY);
  const quadrants = [
    [xPct, yPct],
    [100 - xPct, yPct],
    [xPct, 100 - yPct],
    [100 - xPct, 100 - yPct]
  ];

  cells.forEach((cell, i) => {
    const [wPct, hPct] = quadrants[i];
    const t = clamp((Math.min(wPct, hPct) - MIN_POS) / (MAX_POS - MIN_POS), 0, 1);
    const eased = t * t * (3 - 2 * t);
    const weight = Math.round(MIN_WEIGHT + eased * (MAX_WEIGHT - MIN_WEIGHT));

    if (cell.glyph && weight !== cell.lastWeight) {
      cell.glyph.style.fontVariationSettings = `"wght" ${weight}`;
      cell.lastWeight = weight;
    }

    const threshold = cell.isDominant ? DOMINANT_EXIT : DOMINANT_ENTER;
    const nextDominant = wPct >= threshold && hPct >= threshold;

    if (nextDominant !== cell.isDominant) {
      cell.el.classList.toggle("is-dominant", nextDominant);
      cell.isDominant = nextDominant;
    }
  });
}

async function init() {
  const { wrapper, video, dot } = createCameraPreview();
  const filterX = new OneEuroFilter(FILTER_MIN_CUTOFF, FILTER_BETA);
  const filterY = new OneEuroFilter(FILTER_MIN_CUTOFF, FILTER_BETA);

  let targetX = 76;
  let targetY = 76;
  let currentX = 76;
  let currentY = 76;
  let handLandmarker = null;
  let lastVideoTime = -1;
  let lastFrameTime = performance.now();
  let lastSeenTime = 0;

  function renderLoop(now) {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;

    if (handLandmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const { landmarks } = handLandmarker.detectForVideo(video, now);

      if (landmarks?.length) {
        if (now - lastSeenTime > 250) {
          filterX.reset();
          filterY.reset();
        }
        lastSeenTime = now;

        const indexTip = landmarks[0][8];
        const smoothX = filterX.filter(1 - indexTip.x, now);
        const smoothY = filterY.filter(indexTip.y, now);

        updateFingerDot(wrapper, video, dot, smoothX, smoothY);
        targetX = mapRange(smoothX, CAM_MIN, CAM_MAX, MIN_POS, MAX_POS);
        targetY = mapRange(smoothY, CAM_MIN, CAM_MAX, MIN_POS, MAX_POS);
        grid.classList.add("is-tracking");
      } else if (now - lastSeenTime > 180) {
        dot.style.display = "none";
      }
    }

    const alpha = 1 - Math.exp(-FOLLOW_SPEED * dt);
    currentX += (targetX - currentX) * alpha;
    currentY += (targetY - currentY) * alpha;

    const isTracking = grid.classList.contains("is-tracking");
    if (isTracking) {
      grid.style.gridTemplateColumns = `${currentX.toFixed(3)}% ${(100 - currentX).toFixed(3)}%`;
      grid.style.gridTemplateRows = `${currentY.toFixed(3)}% ${(100 - currentY).toFixed(3)}%`;
    }

    updateCells(isTracking, currentX, currentY);
    requestAnimationFrame(renderLoop);
  }

  requestAnimationFrame(renderLoop);

  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 60 },
        facingMode: "user"
      }
    });
    await video.play();

    const { FilesetResolver, HandLandmarker } = await import(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14"
    );

    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU"
      },
      runningMode: "VIDEO",
      numHands: 1,
      minHandDetectionConfidence: 0.3,
      minHandPresenceConfidence: 0.25,
      minTrackingConfidence: 0.25
    });
  } catch (error) {
    console.error("Errore webcam/MediaPipe:", error);
  }
}

init();