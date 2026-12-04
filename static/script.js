// 사다리타기 프론트엔드 로직
// 1) 인원수 입력 -> 2) 이름/결과 입력칸 생성 -> 3) 서버에서 사다리 생성 -> SVG 애니메이션
// 4) 최종 결과: 팝업 + 팡파레(WebAudio 합성음) + 색종이(canvas) 효과

const SVG_NS = "http://www.w3.org/2000/svg";
const COLORS = ["#e74c3c", "#3498db", "#2ecc71", "#f39c12", "#9b59b6", "#1abc9c",
                "#e67e22", "#e84393", "#00b894", "#6c5ce7", "#d63031", "#0984e3"];
const COL_GAP = 90;   // 세로줄 사이 간격(px)
const ROW_GAP = 28;   // 가로줄 행 간격(px)
const TOP = 60;       // 세로줄 시작 y
const ANIM_MS = 2500; // 한 사람 경로 애니메이션 시간

const $ = (id) => document.getElementById(id);
const countInput = $("count");
const nameFields = $("nameFields");
const resultFields = $("resultFields");
const inputsSection = $("inputs");
const ladderSection = $("ladderSection");
const svg = $("ladder");
const statusMsg = $("statusMsg");
const errorMsg = $("errorMsg");
const startBtn = $("startBtn");
const modal = $("modal");
const finalList = $("finalList");
const canvas = $("confetti");

let running = false;
let audioCtx = null;

// ---------- 1단계: 입력칸 생성 ----------
$("makeInputs").addEventListener("click", () => {
  const count = parseInt(countInput.value, 10);
  if (Number.isNaN(count) || count < 2 || count > 12) {
    alert("참여자 인원은 2~12명 사이로 입력해 주세요.");
    return;
  }
  nameFields.innerHTML = "";
  resultFields.innerHTML = "";
  for (let i = 0; i < count; i++) {
    nameFields.appendChild(makeInput(`참여자 ${i + 1}`, `name-${i}`));
    resultFields.appendChild(makeInput(`결과 ${i + 1} (예: 1등, 꽝)`, `result-${i}`));
  }
  inputsSection.classList.remove("hidden");
  ladderSection.classList.add("hidden");
  errorMsg.textContent = "";
  nameFields.querySelector("input").focus();
});

function makeInput(placeholder, id) {
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = placeholder;
  input.id = id;
  input.maxLength = 20;
  return input;
}

// ---------- 2단계: 사다리 생성 요청 ----------
startBtn.addEventListener("click", async () => {
  if (running) return;
  const count = nameFields.querySelectorAll("input").length;
  if (count === 0) {
    errorMsg.textContent = "먼저 인원수를 입력하고 입력칸을 만들어 주세요.";
    return;
  }
  const names = [];
  const results = [];
  for (let i = 0; i < count; i++) {
    names.push($(`name-${i}`).value.trim());
    results.push($(`result-${i}`).value.trim());
  }
  if (names.some((n) => n === "")) {
    errorMsg.textContent = "모든 참여자 이름을 입력해 주세요.";
    return;
  }
  if (new Set(names).size !== names.length) {
    errorMsg.textContent = "중복된 이름이 있습니다.";
    return;
  }
  errorMsg.textContent = "";

  // 사용자 클릭 직후에 AudioContext를 만들어야 브라우저가 소리를 허용한다.
  ensureAudio();

  running = true;
  startBtn.disabled = true;
  try {
    const res = await fetch("/api/ladder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names, results }),
    });
    const data = await res.json();
    if (!res.ok) {
      errorMsg.textContent = data.error || "오류가 발생했습니다.";
      return;
    }
    ladderSection.classList.remove("hidden");
    drawLadder(data);
    await animateAll(data);
    showFinal(data.final);
  } catch (err) {
    errorMsg.textContent = "서버와 통신하지 못했습니다: " + err.message;
  } finally {
    running = false;
    startBtn.disabled = false;
  }
});

// ---------- 사다리 그리기 ----------
function drawLadder(data) {
  const n = data.columns;
  const bottom = TOP + data.rows * ROW_GAP + 20;
  const width = 60 + (n - 1) * COL_GAP + 60;
  svg.setAttribute("viewBox", `0 0 ${width} ${bottom + 70}`);
  svg.setAttribute("width", width);
  svg.setAttribute("height", bottom + 70);
  svg.innerHTML = "";

  const x = (i) => 60 + i * COL_GAP;

  // 세로줄
  for (let i = 0; i < n; i++) {
    line(x(i), TOP, x(i), bottom, "#444", 3);
  }
  // 가로줄
  data.rungs.forEach((row, r) => {
    const y = TOP + (r + 0.5) * ROW_GAP;
    row.forEach((on, i) => {
      if (on) line(x(i), y, x(i + 1), y, "#444", 3);
    });
  });
  // 이름(위) / 결과(아래) 텍스트
  for (let i = 0; i < n; i++) {
    text(x(i), TOP - 22, data.paths[i].name, "#222", 15, true);
    text(x(i), bottom + 28, data.results[i], "#c0392b", 15, true);
  }
  // 경로 선(처음에는 숨김)
  data.paths.forEach((p, i) => {
    const pathEl = document.createElementNS(SVG_NS, "path");
    pathEl.setAttribute("d", buildPathD(p.path, data.rows, x, bottom));
    pathEl.setAttribute("stroke", COLORS[i % COLORS.length]);
    pathEl.setAttribute("stroke-width", 5);
    pathEl.setAttribute("fill", "none");
    pathEl.setAttribute("stroke-linecap", "round");
    pathEl.setAttribute("stroke-linejoin", "round");
    pathEl.id = `path-${i}`;
    svg.appendChild(pathEl);
    const len = pathEl.getTotalLength();
    pathEl.style.strokeDasharray = len;
    pathEl.style.strokeDashoffset = len;
    pathEl.dataset.len = len;
  });
  statusMsg.textContent = "각자 이름을 따라 사다리가 내려가는 중...";
}

function buildPathD(cols, rows, x, bottom) {
  // cols[r] = r번째 행 경계에서의 열, 가로 이동은 행의 중간 높이에서 일어난다.
  let d = `M ${x(cols[0])} ${TOP}`;
  for (let r = 0; r < rows; r++) {
    const y = TOP + (r + 0.5) * ROW_GAP;
    d += ` L ${x(cols[r])} ${y} L ${x(cols[r + 1])} ${y}`;
  }
  d += ` L ${x(cols[rows])} ${bottom}`;
  return d;
}

function line(x1, y1, x2, y2, color, width) {
  const el = document.createElementNS(SVG_NS, "line");
  el.setAttribute("x1", x1); el.setAttribute("y1", y1);
  el.setAttribute("x2", x2); el.setAttribute("y2", y2);
  el.setAttribute("stroke", color);
  el.setAttribute("stroke-width", width);
  el.setAttribute("stroke-linecap", "round");
  svg.appendChild(el);
  return el;
}

function text(x, y, content, color, size, bold) {
  const el = document.createElementNS(SVG_NS, "text");
  el.setAttribute("x", x);
  el.setAttribute("y", y);
  el.setAttribute("text-anchor", "middle");
  el.setAttribute("fill", color);
  el.setAttribute("font-size", size);
  el.setAttribute("font-weight", bold ? "bold" : "normal");
  el.textContent = content;
  svg.appendChild(el);
  return el;
}

// ---------- 경로 애니메이션 ----------
function animateAll(data) {
  return new Promise((resolve) => {
    const start = performance.now();
    const elements = data.paths.map((_, i) => $(`path-${i}`));
    function frame(now) {
      const t = Math.min((now - start) / ANIM_MS, 1);
      elements.forEach((el) => {
        const len = parseFloat(el.dataset.len);
        el.style.strokeDashoffset = len * (1 - t);
      });
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

// ---------- 최종 결과: 팝업 + 사운드 + 색종이 ----------
function showFinal(final) {
  statusMsg.textContent = "최종 결과가 나왔습니다!";
  finalList.innerHTML = "";
  final.forEach((f, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<b>${escapeHtml(f.name)}</b> → ${escapeHtml(f.result)}`;
    li.style.borderLeftColor = COLORS[i % COLORS.length];
    finalList.appendChild(li);
  });
  modal.classList.remove("hidden");
  playFanfare();
  startConfetti();
}

$("closeModal").addEventListener("click", () => {
  modal.classList.add("hidden");
  stopConfetti();
});

$("resetBtn").addEventListener("click", () => {
  ladderSection.classList.add("hidden");
  svg.innerHTML = "";
  inputsSection.scrollIntoView({ behavior: "smooth" });
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]);
}

// ---------- 팡파레 (WebAudio로 합성) ----------
function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
}

function playNote(freq, startTime, duration, type = "square", volume = 0.15) {
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(startTime);
  osc.stop(startTime + duration);
}

function playFanfare() {
  ensureAudio();
  if (!audioCtx) return;
  const t = audioCtx.currentTime + 0.05;
  // 음표: [주파수(Hz), 시작 오프셋(초), 길이(초)]
  const notes = [
    [523, 0.0, 0.18], [659, 0.18, 0.18], [784, 0.36, 0.18], [1047, 0.54, 0.5],
    [784, 1.1, 0.18], [1047, 1.3, 0.8],
  ];
  notes.forEach(([f, off, dur]) => playNote(f, t + off, dur, "square", 0.12));
  // 저음 베이스
  [262, 196, 262, 392].forEach((f, i) => playNote(f, t + i * 0.27, 0.25, "triangle", 0.25));
  // 드럼 느낌의 노이즈 (심벌)
  [0.0, 0.54, 1.3].forEach((off) => playNoise(t + off));
}

function playNoise(startTime) {
  const bufferSize = audioCtx.sampleRate * 0.15;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const gain = audioCtx.createGain();
  gain.gain.value = 0.15;
  src.connect(gain);
  gain.connect(audioCtx.destination);
  src.start(startTime);
}

// ---------- 색종이 효과 (canvas) ----------
let confettiParticles = [];
let confettiId = null;

function startConfetti() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  confettiParticles = [];
  for (let i = 0; i < 180; i++) {
    confettiParticles.push({
      x: Math.random() * canvas.width,
      y: -Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 3,
      vy: 2 + Math.random() * 4,
      size: 6 + Math.random() * 6,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
    });
  }
  const ctx = canvas.getContext("2d");
  const endAt = performance.now() + 4000;
  function draw(now) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    confettiParticles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.spin;
      if (p.y > canvas.height + 20) p.y = -20;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    });
    if (now < endAt) {
      confettiId = requestAnimationFrame(draw);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      confettiId = null;
    }
  }
  if (confettiId) cancelAnimationFrame(confettiId);
  confettiId = requestAnimationFrame(draw);
}

function stopConfetti() {
  if (confettiId) cancelAnimationFrame(confettiId);
  confettiId = null;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
