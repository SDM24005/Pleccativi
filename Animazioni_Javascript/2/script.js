const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const gridA = document.getElementById("gridA");
const gridB = document.getElementById("gridB");
const textLayer = document.getElementById("textLayer");
const weightEl = document.getElementById("weightValue");

const NUM_ROWS = 16;
const NUM_COLS = 10;
const WORD = ["I", "S", "I", "A", "U"];

let detector;
let mouthProgress = 0; // 0 = tutto bianco, 1 = tutto nero
let timePhase = 0;

function createCells(container) {
  const cells = [];
  for (let r = 0; r < NUM_ROWS; r++) {
    for (let c = 0; c < NUM_COLS; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";

      const check = document.createElement("div");
      check.className = "check";

      cell.appendChild(check);
      container.appendChild(cell);
      cells.push({ el: check, r, c });
    }
  }
  return cells;
}

function createTextCells(container) {
  const glyphs = [];
  for (let r = 0; r < NUM_ROWS; r++) {
    for (let c = 0; c < NUM_COLS; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";

      const span = document.createElement("span");
      span.className = "glyph";
      span.textContent = WORD[c % WORD.length];

      cell.appendChild(span);
      container.appendChild(cell);
      glyphs.push(span);
    }
  }
  return glyphs;
}

const checksA = createCells(gridA);
const checksB = createCells(gridB);
const glyphs = createTextCells(textLayer);

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

function drawFace(points) {
  ctx.fillStyle = "red";
  for (const p of points) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "lime";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(points[13].x, points[13].y); // labbro superiore
  ctx.lineTo(points[14].x, points[14].y); // labbro inferiore
  ctx.stroke();
}

function updateGrids() {
  timePhase += 0.035;

  // Bocca chiusa: tutto bianco -> quadratini a 0 e font thin (100)
  if (mouthProgress <= 0.005) {
    for (let i = 0; i < checksA.length; i++) {
      checksA[i].el.style.transform = "scaleX(0)";
      checksB[i].el.style.transform = "scaleX(0)";
      glyphs[i].style.fontVariationSettings = `"ital" 0, "wdth" 100, "wght" 100`;
    }
    return;
  }

  // Bocca ben aperta: tutto nero -> quadratini pieni e font bold al massimo (900)
  if (mouthProgress >= 0.995) {
    for (let i = 0; i < checksA.length; i++) {
      checksA[i].el.style.transform = "scaleX(1.01)";
      checksB[i].el.style.transform = "scaleX(1.01)";
      glyphs[i].style.fontVariationSettings = `"ital" 0, "wdth" 100, "wght" 900`;
    }
    return;
  }

  for (let i = 0; i < checksA.length; i++) {
    const { r, c } = checksA[i];

    const rowNorm = r / (NUM_ROWS - 1);
    const colNorm = c / (NUM_COLS - 1);

    // GRIGLIA A: gradientA raggiunge al massimo ~1.44 nell'angolo in basso a sinistra.
    // Sottraendo 1.44, a mouthProgress ≈ 0 si parte esattamente dalle punte più piccole (0.01)
    // e si cresce linearmente fino a riempire tutto (1.0) quando mouthProgress = 1.
    const waveA = Math.sin(colNorm * 2.4 - timePhase) * 0.14;
    const gradientA = rowNorm * 0.65 + (1 - colNorm) * 0.65 + waveA;
    const scaleA = map(mouthProgress * 2.44 + gradientA - 1.44, 0, 1, 0, 1);

    // GRIGLIA B (opposta in alto a destra): gradientB raggiunge al massimo ~1.34.
    // Sottraendo 1.34, anche queste punte partono minuscole e crescono linearmente insieme alla A.
    const waveB = Math.cos(colNorm * 2.4 + timePhase * 0.8) * 0.14;
    const gradientB = (1 - rowNorm) * 0.55 + colNorm * 0.65 + waveB;
    const scaleB = map(mouthProgress * 2.34 + gradientB - 1.34, 0, 1, 0, 1);

    const finalScaleA = scaleA >= 0.99 ? 1.01 : scaleA;
    const finalScaleB = scaleB >= 0.99 ? 1.01 : scaleB;

    checksA[i].el.style.transform = `scaleX(${finalScaleA.toFixed(3)})`;
    checksB[i].el.style.transform = `scaleX(${finalScaleB.toFixed(3)})`;

    // Peso del font legato all'espansione dei box neri nella singola cella (100 = thin -> 900 = bold)
    const cellBlackCoverage = Math.min(1, Math.max(scaleA, scaleB));
    const weight = Math.round(map(cellBlackCoverage, 0, 1, 100, 900));
    glyphs[i].style.fontVariationSettings = `"ital" 0, "wdth" 100, "wght" ${weight}`;
  }
}

async function detect() {
  const faces = await detector.estimateFaces(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  weightEl.textContent = "Mouth: no face";

  for (const face of faces) {
    const points = face.keypoints;

    // la grandezza del viso: dalla fronte (10) al mento (152)
    const faceSize = distance(points[10], points[152]);

    // quanto è aperta la bocca: dal labbro superiore (13) a quello inferiore (14)
    const open = distance(points[13], points[14]) / faceSize;

    // Meno sensibile: richiede un'apertura massima (0.26) per arrivare al 100%
// Range intermedio (0.015 -> 0.19)
// Parte da 0.025 (evita scatti a bocca chiusa) fino a 0.19 (massima apertura)
    mouthProgress = map(open, 0.025, 0.19, 0, 1);      
    "Mouth: " + Math.round(mouthProgress * 100) + "% (" + open.toFixed(2) + ")";

    drawFace(points);
  }

  updateGrids();
  requestAnimationFrame(detect);
}

async function start() {
  try {
    await tf.setBackend("webgl");
    await tf.ready();

    detector = await faceLandmarksDetection.createDetector(
      faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh,
      {
        runtime: "mediapipe",
        solutionPath: "https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh",
        maxFaces: 1,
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