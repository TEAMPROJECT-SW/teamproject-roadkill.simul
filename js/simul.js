
/**
 * simul.js — 시뮬레이션 페이지 전용 스크립트
 * - 메뉴 토글, 기록 저장소(WILD_ROAD_STORAGE_KEY, getWildRoadRecords)는 common.js 것을 사용
 * - 기록 형식은 common.js의 DEFAULT_RECORDS와 동일:
 *   { date, animal, difficulty, result("성공"|"충돌"), score, speed }
 * - 도감에서 simul.html?animal=boar 로 넘어오면 해당 동물이 미리 선택됩니다.
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const IMG_DIR = "asset/image/";

  /* ---------- 동물 데이터 (img 파일이 없으면 이모지로 대체) ---------- */
  const ANIMALS = {
    deer: {
      name: "고라니", emoji: "🦌", img: "deer.png",
      tip: "상향등을 하향등으로 바꾸고(L), 짧은 경적 2회(H), 급제동 없이 속도를 50km/h 이하로 줄이세요.",
      ok: (s) => s.low && s.horn >= 2 && s.v <= 50
    },
    boar: {
      name: "멧돼지", emoji: "🐗", img: "boar.png",
      tip: "경적은 금지! 속도를 20km/h 이하로 줄이고 서행·정지하며 무리가 모두 지나가길 기다리세요.",
      ok: (s) => s.v <= 20 && s.horn === 0
    },
    raccoon: {
      name: "너구리", emoji: "🦝", img: "raccoon.png",
      tip: "비상등(B)을 켜고 40km/h 이하로 서행하며 통과하세요. 무리한 급조향은 금물입니다.",
      ok: (s) => s.haz && s.v <= 40
    },
    roe: {
      name: "노루", emoji: "🦌", img: "roe.png",
      tip: "전방을 주시하며 40km/h 이하로 감속하고 하향등(L)으로 불빛에 당황하지 않게 하세요.",
      ok: (s) => s.low && s.v <= 40
    }
  };
  const LEVEL_NAME = { 60: "쉬움", 80: "보통", 100: "어려움" };

  /* 캔버스 색상 (common.css 팔레트와 맞춤) */
  const COLOR = {
    mint: "#34d399", amber: "#facc15", orange: "#f97316",
    skyTop: "#0b1120", skyBottom: "#16314a",
    ground: "#0d1f1a", hill: "#08140f", road: "#1f2937"
  };

  Object.values(ANIMALS).forEach((a) => {
    a.image = new Image();
    a.loaded = false;
    a.image.onload = () => { a.loaded = true; if (S && !S.run) draw(); };
    a.image.src = IMG_DIR + a.img;
  });

  const cv = $("simCanvas");
  const ctx = cv.getContext("2d");
  let S = null, raf = 0, last = 0, typ = "deer";

  /* ---------- 진행 제어 ---------- */
  function reset() {
    stop();
    typ = $("animalSelect").value;
    S = {
      v: +$("levelSelect").value, d: 220, horn: 0,
      low: false, haz: false, brake: false,
      off: 0, ax: 0, clr: false, ct: 0, st: 0,
      run: false, end: false
    };
    const res = $("resultBox");
    res.textContent = "";
    res.className = "result-box";
    $("tipBox").hidden = !$("tipToggle").checked;
    $("tipBox").textContent = "💡 튜토리얼 팁: " + ANIMALS[typ].tip;
    updateHud();
    draw();
  }

  function start() {
    reset();
    S.run = true;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (S) S.run = false;
    cancelAnimationFrame(raf);
  }

  function tick(now) {
    if (!S.run) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    draw();
    updateHud();
    if (S.run) raf = requestAnimationFrame(tick);
  }

  function step(dt) {
    if (S.brake) S.v = Math.max(0, S.v - 22 * dt);
    S.d -= (S.v / 3.6) * dt;
    S.off += S.v * dt * 0.004;

    if (!S.clr && S.d < 150 && ANIMALS[typ].ok(S)) {
      S.clr = true;
      S.dc = Math.max(0, S.d);
      S.vc = S.v;
    }
    if (S.clr) {
      S.ct += dt;
      S.ax = Math.min(1.3, S.ct * 0.8);
      if (S.ct > 1.8) finish(true);
      return;
    }
    if (S.d <= 0) return finish(false, "💥 동물과 충돌했습니다!");
    if (S.v < 1) {
      S.st += dt;
      if (S.st > 4) finish(false, "정차만 했어요. 동물별 대처법을 수행하지 못했습니다.");
    }
  }

  function finish(win, msg) {
    if (S.end) return;
    S.end = true;
    S.run = false;

    const score = win ? 800 + Math.round(S.dc * 2) : 0;
    const speed = Math.round(win ? S.vc : S.v);
    const res = $("resultBox");
    res.className = "result-box " + (win ? "win" : "lose");
    res.textContent = win
      ? "✅ 안전하게 통과! 점수 " + score + "점"
      : msg + " (속도 " + speed + "km/h) — 대처법: " + ANIMALS[typ].tip;

    saveRecord({
      date: formatDate(new Date()),
      animal: ANIMALS[typ].name,
      difficulty: LEVEL_NAME[$("levelSelect").value],
      result: win ? "성공" : "충돌",
      score: score,
      speed: speed
    });
  }

  /* "2026.11.27 오후 10:56" 형식 (common.js의 기본 기록과 동일) */
  function formatDate(d) {
    const p2 = (n) => String(n).padStart(2, "0");
    const h = d.getHours();
    const ampm = h >= 12 ? "오후" : "오전";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return d.getFullYear() + "." + p2(d.getMonth() + 1) + "." + p2(d.getDate()) +
      " " + ampm + " " + p2(h12) + ":" + p2(d.getMinutes());
  }

  /* common.js의 저장소 키/함수를 사용해 기록 저장 */
  function saveRecord(rec) {
    try {
      const list = getWildRoadRecords();
      list.unshift(rec);
      localStorage.setItem(WILD_ROAD_STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
    } catch (e) { /* 저장 실패 시 무시 */ }
  }

  /* ---------- HUD ---------- */
  function updateHud() {
    $("hudDist").textContent = Math.max(0, Math.round(S.d)) + "m";
    $("hudSpeed").textContent = Math.round(S.v) + " km/h";
    $("hudLight").textContent = S.low ? "하향등" : "상향등";
    $("hudHazard").textContent = S.haz ? "ON" : "OFF";
    $("hudHorn").textContent = S.horn;
    $("brakeBtn").classList.toggle("on", S.brake);
    $("lightBtn").classList.toggle("on", S.low);
    $("hazardBtn").classList.toggle("on", S.haz);
  }

  /* ---------- 그리기 ---------- */
  function drawAnimal(a, x, y, size) {
    if (a.loaded) {
      const ratio = a.image.naturalWidth / a.image.naturalHeight || 1;
      const h = size * 1.2, w = h * ratio;
      ctx.drawImage(a.image, x - w / 2, y - h / 2, w, h);
    } else {
      ctx.font = size + "px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(a.emoji, x, y);
    }
  }

  function draw() {
    const c = ctx, W = 640, H = 340, hz = 120;
    const p = Math.min(1, Math.max(0, 1 - S.d / 220));

    const g = c.createLinearGradient(0, 0, 0, hz);
    g.addColorStop(0, COLOR.skyTop);
    g.addColorStop(1, COLOR.skyBottom);
    c.fillStyle = g;
    c.fillRect(0, 0, W, hz);

    c.fillStyle = COLOR.ground;
    c.fillRect(0, hz, W, H - hz);
    c.fillStyle = COLOR.hill;
    for (let i = 0; i < 14; i++) {
      const x = i * 48 + ((i * 37) % 20) - 10, h = 50 + ((i * 29) % 40);
      c.beginPath();
      c.moveTo(x, hz + 5);
      c.lineTo(x + 22, hz - h);
      c.lineTo(x + 44, hz + 5);
      c.fill();
    }

    c.fillStyle = COLOR.road;
    c.beginPath();
    c.moveTo(W / 2 - 25, hz);
    c.lineTo(W / 2 + 25, hz);
    c.lineTo(W / 2 + 330, H);
    c.lineTo(W / 2 - 330, H);
    c.fill();
    c.strokeStyle = "#cbd5e1";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(W / 2 - 25, hz);
    c.lineTo(W / 2 - 330, H);
    c.moveTo(W / 2 + 25, hz);
    c.lineTo(W / 2 + 330, H);
    c.stroke();

    c.fillStyle = COLOR.amber;
    for (let i = 0; i < 8; i++) {
      const q = (i / 8 + S.off) % 1, y = hz + (H - hz) * q * q;
      c.fillRect(W / 2 - 1 - 4 * q, y, 2 + 8 * q, 3 + 22 * q * q);
    }

    c.fillStyle = "rgba(255,225,130," + (S.low ? 0.14 : 0.3) + ")";
    const bw = S.low ? 70 : 130;
    c.beginPath();
    c.moveTo(W / 2 - 30, 290);
    c.lineTo(W / 2 - bw, 150);
    c.lineTo(W / 2 + bw, 150);
    c.lineTo(W / 2 + 30, 290);
    c.fill();

    if (S.d < 220) {
      drawAnimal(ANIMALS[typ], W / 2 + S.ax * (150 + p * 220), 130 + 160 * p * p, 16 + p * 110);
    }

    // 내 차
    c.fillStyle = "#2f6fd0";
    c.fillRect(W / 2 - 40, 296, 80, 34);
    c.fillRect(W / 2 - 28, 284, 56, 16);
    c.fillStyle = S.brake ? "#ff2a2a" : "#b01818";
    c.fillRect(W / 2 - 38, 306, 12, 8);
    c.fillRect(W / 2 + 26, 306, 12, 8);

    if (S.haz && Math.floor(performance.now() / 300) % 2) {
      c.fillStyle = COLOR.orange;
      c.beginPath();
      c.arc(W / 2 - 44, 322, 6, 0, 7);
      c.arc(W / 2 + 44, 322, 6, 0, 7);
      c.fill();
    }

    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    if (S.run && !S.clr && S.d < 150) {
      c.fillStyle = COLOR.amber;
      c.font = "bold 20px 'Noto Sans KR', sans-serif";
      c.fillText("⚠ 전방 " + ANIMALS[typ].name + " 출몰! (" + Math.max(0, Math.round(S.d)) + "m)", W / 2, 50);
      c.fillText("감속 필요", W / 2, 78);
    } else if (!S.run && !S.end) {
      c.fillStyle = COLOR.mint;
      c.font = "bold 18px 'Noto Sans KR', sans-serif";
      c.fillText("시작 버튼을 눌러 주세요", W / 2, 60);
    }
  }

  /* ---------- 조작 ---------- */
  const horn  = () => { if (S && S.run) { S.horn++; updateHud(); } };
  const low   = () => { if (S && S.run) S.low = !S.low; };
  const haz   = () => { if (S && S.run) S.haz = !S.haz; };
  const brake = (v) => { if (S) S.brake = v; };

  addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "select" || tag === "input") return;
    if (e.code === "Space") { e.preventDefault(); brake(true); }
    if (e.code === "KeyH" && !e.repeat) horn();
    if (e.code === "KeyL" && !e.repeat) low();
    if (e.code === "KeyB" && !e.repeat) haz();
  });
  addEventListener("keyup", (e) => { if (e.code === "Space") brake(false); });

  const brakeBtn = $("brakeBtn");
  brakeBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); brake(true); });
  ["pointerup", "pointerleave", "pointercancel"].forEach((t) =>
    brakeBtn.addEventListener(t, () => brake(false))
  );
  $("hornBtn").addEventListener("click", horn);
  $("lightBtn").addEventListener("click", low);
  $("hazardBtn").addEventListener("click", haz);
  $("startBtn").addEventListener("click", start);
  $("animalSelect").addEventListener("change", reset);
  $("levelSelect").addEventListener("change", reset);
  $("tipToggle").addEventListener("change", () => {
    $("tipBox").hidden = !$("tipToggle").checked;
  });

  /* ---------- 초기화 ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    const q = new URLSearchParams(location.search).get("animal");
    if (q && ANIMALS[q]) $("animalSelect").value = q;
    reset();
  });
})();
const animal = new URLSearchParams(location.search).get("animal");
const animalSelect = document.getElementById("animalSelect");
const exists = Array.from(animalSelect.options).some((option) => option.value === animal);

if (exists) {
  animalSelect.value = animal;
}
