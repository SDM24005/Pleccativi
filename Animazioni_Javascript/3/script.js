const video = document.getElementById("webcam");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const glyph = document.querySelector(".glyph");
const sheet = document.querySelector(".sheet") || document.getElementById("sheet");

const LEFT_HAND = "Right"; // la tua mano sinistra (spessore + dimensione)
const RIGHT_HAND = "Left"; // la tua mano destra (solo punta indice: punto 8)

// le ossa dell'intera mano (per la mano sinistra)
const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
];

let detector;

// variabili per la posizione fluida e la scia cinetica
let hasMoved = false;
let currentX = window.innerWidth / 2;
let currentY = window.innerHeight / 2;
const trail = [];
const MAX_GHOSTS = 45;

// distanza tra due punti
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// trasforma un numero da un intervallo (a, b) a un altro (c, d), restando dentro c-d
function map(value, a, b, c, d) {
  const t = Math.min(Math.max((value - a) / (b - a), 0), 1);
  return c + t * (d - c);
}

// blocca un valore tra min e max (se la lettera è più grande del foglio, la centra)
function clamp(value, min, max) {
  if (min > max) return (min + max) / 2;
  return Math.min(Math.max(value, min), max);
}

// restituisce i limiti entro cui la lettera può muoversi (#sheet oppure l'intero schermo)
function getBounds() {
  if (sheet) {
    return sheet.getBoundingClientRect();
  }
  return {
    left: 0,
    top: 0,
    right: window.innerWidth,
    bottom: window.innerHeight,
  };
}

// applica la posizione mantenendo sempre tutta la lettera dentro i bordi
function updateGlyphPosition() {
  if (!hasMoved) return;

  glyph.style.position = "fixed";
  glyph.style.width = "max-content";
  glyph.style.height = "max-content";
  glyph.style.lineHeight = "1";
  glyph.style.margin = "0";

  const bounds = getBounds();
  const halfW = glyph.offsetWidth / 2;
  const halfH = glyph.offsetHeight / 2;

  const safeX = clamp(currentX, bounds.left + halfW, bounds.right - halfW);
  const safeY = clamp(currentY, bounds.top + halfH, bounds.bottom - halfH);

  glyph.style.left = safeX + "px";
  glyph.style.top = safeY + "px";
  glyph.style.transform = "translate(-50%, -50%)";
}

// aggiorna e dissolve le copie fantasma della scia a ogni frame
function updateTrail() {
  for (let i = trail.length - 1; i >= 0; i--) {
    const ghost = trail[i];
    const nextOpacity = parseFloat(ghost.dataset.opacity) - parseFloat(ghost.dataset.decay);

    if (nextOpacity <= 0) {
      ghost.remove();
      trail.splice(i, 1);
    } else {
      ghost.dataset.opacity = nextOpacity;
      ghost.style.opacity = nextOpacity;
    }
  }
}

/* MANO SINISTRA */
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

/* INDICE DESTRO */
function drawIndexTip(tip) {
  ctx.strokeStyle = "cyan";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 10, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "lime";
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

async function detect() {
  const hands = await detector.estimateHands(video, { flipHorizontal: false });

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  updateTrail();

  for (const hand of hands) {
    const points = hand.keypoints;

    if (hand.handedness === LEFT_HAND) {
      const handSize = distance(points[0], points[9]);
      const open = distance(points[4], points[8]) / handSize;

      const weight = map(open, 0.15, 1.2, 100, 900);
      glyph.style.fontVariationSettings = `"ital" 0, "wdth" 0, "wght" ${weight}`;

      const size = map(open, 0.15, 1.2, 50, 400);
      glyph.style.fontSize = size + "px";

      updateGlyphPosition();
      drawHand(points);
    }

    if (hand.handedness === RIGHT_HAND) {
      hasMoved = true;

      const tip = points[8];
      const bounds = getBounds();
      const normX = 1 - tip.x / canvas.width;
      const normY = tip.y / canvas.height;

      const targetX = bounds.left + normX * (bounds.right - bounds.left);
      const targetY = bounds.top + normY * (bounds.bottom - bounds.top);

      currentX += (targetX - currentX) * 0.35;
      currentY += (targetY - currentY) * 0.35;

      updateGlyphPosition();

      const indexTotalLength =
        distance(points[5], points[6]) +
        distance(points[6], points[7]) +
        distance(points[7], points[8]);
      const straightness = distance(points[5], points[8]) / indexTotalLength;

      const persistence = map(straightness, 0.55, 0.96, 0, 1);

      if (persistence > 0.08) {
        const ghost = glyph.cloneNode(true);
        ghost.style.pointerEvents = "none";
        ghost.dataset.opacity = "0.5";
        ghost.dataset.decay = map(persistence, 0, 1, 0.12, 0.015);
        ghost.style.opacity = ghost.dataset.opacity;

        glyph.parentNode.insertBefore(ghost, glyph);
        trail.push(ghost);

        if (trail.length > MAX_GHOSTS) {
          const oldest = trail.shift();
          oldest.remove();
        }
      }

      drawIndexTip(tip);
    }
  }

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
    console.error(error);
  }
}

start();