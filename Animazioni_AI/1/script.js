const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const gridA = document.getElementById("gridA");
const weightEl = document.getElementById("weightValue");
const letterEl = document.getElementById("letterValue");

const WORD = ["I", "S", "I", "A", "U"];
const NUM_ROWS = 18;

const STYLE_HAND = "Right"; 
const AMP_HAND = "Left";   

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

let detector;

let currentWeight = 400;
let waveSpeed = 0.04;
let waveAmplitude = 1.8;
let phase = 0;

function buildGrid(container) {
  const rows = [];
  for (let r = 0; r < NUM_ROWS; r++) {
    const row = document.createElement("div");
    row.className = "row";
    for (let c = 0; c < 5; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      const span = document.createElement("span");
      span.className = "glyph";
      span.textContent = WORD[c];
      cell.appendChild(span);
      row.appendChild(cell);
    }
    container.appendChild(row);
    rows.push(row);
  }
  return rows;
}

const rowsA = buildGrid(gridA);
const allGlyphs = gridA.querySelectorAll(".glyph");

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function drawHand(points) {
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  for (const bone of BONES) {
    const start = points[bone[0]];
    const end = points[bone[1]];
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    ctx.fillStyle = "red";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(-1, 1);
    ctx.fillStyle = "lime";
    ctx.font = "10px Helvetica";
    ctx.fillText(i, 5, -5);
    ctx.restore();
  }

  ctx.strokeStyle = "lime";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[4].x, points[4].y);
  ctx.lineTo(points[8].x, points[8].y);
  ctx.stroke();
}

function updateWaves() {
  phase -= waveSpeed;

  // Spessore variabile a scatti di 100 unità
  const steppedWeight = Math.round(currentWeight / 100) * 100;
  const clampedWeight = Math.max(100, Math.min(900, steppedWeight));
  const fontSetting = `"ital" 0, "wdth" 100, "wght" ${clampedWeight}`;
  for (const g of allGlyphs) {
    g.style.fontVariationSettings = fontSetting;
  }

  for (let r = 0; r < NUM_ROWS; r++) {
    // Frequenza calibrata sulle 18 righe per disegnare una curva ben leggibile
    const rawWave = Math.sin(r * 0.35 + phase);
    
    // 9 gradini discreti (-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1):
    // disegna una forma d'onda progressiva pur facendo scattare i moduli
    const stepWave = Math.round(rawWave * 4) / 4;

    const center = Math.max(0.25, 1.4 + stepWave * waveAmplitude);
    const mid = Math.max(0.25, 1.4 - stepWave * (waveAmplitude * 0.45));
    const outer = Math.max(0.2, 1.2 - stepWave * (waveAmplitude * 0.25));

    rowsA[r].style.gridTemplateColumns = `${outer}fr ${mid}fr ${center}fr ${mid}fr ${outer}fr`;
  }
}

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  weightEl.textContent = "Weight / Speed: -";
  letterEl.textContent = "Amplitude: -";

  for (const hand of hands) {
    const points = hand.keypoints;
    const handSize = distance(points[0], points[9]);
    const open = distance(points[4], points[8]) / handSize;

if (hand.handedness === STYLE_HAND) {
      currentWeight = map(open, 0.15, 1.2, 100, 900);
      waveSpeed = map(open, 0.15, 1.2, 0.01, 0.28);
      weightEl.textContent =
        "Weight: " + Math.round(currentWeight) + " | Speed: " + waveSpeed.toFixed(2);
    }

    if (hand.handedness === AMP_HAND) {
      waveAmplitude = map(open, 0.15, 1.2, 0.2, 3.2);
      letterEl.textContent =
        "Amplitude: " + waveAmplitude.toFixed(2) + " (" + open.toFixed(2) + ")";
    }

    drawHand(points);
  }

  updateWaves();
  requestAnimationFrame(detect);
}

async function start() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await handPoseDetection.createDetector(
      handPoseDetection.SupportedModels.MediaPipeHands,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/hands",
        modelType: "full",
        maxHands: 2,
      },
    );

    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    video.addEventListener("loadeddata", () => {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      detect();
    });
  } catch (error) {
    weightEl.textContent = "Error: " + error.message;
  }
}

start();