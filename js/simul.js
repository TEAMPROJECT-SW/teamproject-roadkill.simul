
/**
 * simul.js — 시뮬레이션 페이지 전용 스크립트
 * - 메뉴 토글, 기록 저장소(WILD_ROAD_STORAGE_KEY, getWildRoadRecords)는 common.js 것을 사용
 * - 기록 형식은 common.js의 DEFAULT_RECORDS와 동일:
 *   { date, animal, difficulty, result("성공"|"충돌"), score, speed }
 * - 도감에서 simul.html?animal=boar 로 넘어오면 해당 동물이 미리 선택됩니다.
 * - 동물별 배경: asset/image/sim/bg_<동물>.png (길·헤드라이트·차량은 코드가 덧그림)
 */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const IMG_DIR = "asset/image/sim_animal/";   // 시뮬레이션 전용 실사 색상 버전 (도감은 animal/ 그대로)
  const BG_DIR = "asset/image/sim/";

  /* ---------- 동물 데이터 (img 파일이 없으면 이모지, bg 파일이 없으면 기본 그라데이션) ---------- */
  const ANIMALS = {
    deer: {
      name: "고라니", emoji: "🦌", img: "deer.png", bg: "bg_deer.png",                // 야간 국도
      tip: "상향등을 하향등으로 바꾸고(L), 짧은 경적 2회(H), 급제동 없이 속도를 50km/h 이하로 줄이세요.",
      ok: (s) => s.low && s.horn >= 2 && s.v <= 50
    },
    boar: {
      name: "멧돼지", emoji: "🐗", img: "boar.png", bg: "bg_boar.png", fog: true,    // 안개 산길
      tip: "경적은 금지! 속도를 20km/h 이하로 줄이고 서행·정지하며 무리가 모두 지나가길 기다리세요.",
      ok: (s) => s.v <= 20 && s.horn === 0
    },
    raccoon: {
      name: "너구리", emoji: "🦝", img: "raccoon.png", bg: "bg_raccoon.png",        // 황혼 지방도
      tip: "비상등(B)을 켜고 40km/h 이하로 서행하며 통과하세요. 무리한 급조향은 금물입니다.",
      ok: (s) => s.haz && s.v <= 40
    },
    roe: {
      name: "노루", emoji: "🦌", img: "roe.png", bg: "bg_roe.png",                 // 산악 국도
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
    // 동물 이미지
    a.image = new Image();
    a.loaded = false;
    a.image.onload = () => { a.loaded = true; if (S && !S.run) draw(); };
    a.image.src = IMG_DIR + a.img;

    // 배경 이미지
    a.bgImage = new Image();
    a.bgLoaded = false;
    a.bgImage.onload = () => { a.bgLoaded = true; if (S && !S.run) draw(); };
    a.bgImage.src = BG_DIR + a.bg;
  });

  const cv = $("simCanvas");
  const ctx = cv.getContext("2d");
    /* 캔버스 선명도: 화면에 보이는 크기 × 화면 배율만큼 실제 픽셀을 늘리고,
     그리는 좌표는 기존처럼 640×340 기준으로 유지 */
  const BASE_W = 640, BASE_H = 340;
  function fitCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const cssW = cv.getBoundingClientRect().width || BASE_W;
    const scale = (cssW / BASE_W) * dpr;
    cv.width = Math.round(BASE_W * scale);     // width를 바꾸면 이전 배율이 초기화됨
    cv.height = Math.round(BASE_H * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingQuality = "high";
    if (S) draw();
  }
  addEventListener("resize", fitCanvas);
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

    // 멈춘 상태(v<1)라면 거리와 관계없이 대처법 충족 여부를 판정
    if (!S.clr && (S.d < 150 || S.v < 1) && ANIMALS[typ].ok(S)) {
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

    const score = win ? 800 + Math.round(Math.min(150, S.dc) * 2) : 0;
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
  /* 동물을 발(이미지 아래쪽) 기준으로 그림: footY = 동물이 서 있는 노면 높이 */
  function drawAnimal(a, x, footY, size) {
    if (a.loaded) {
      const ratio = a.image.naturalWidth / a.image.naturalHeight || 1;
      const h = size * 1.2, w = h * ratio;
      if (a.footGap === undefined) a.footGap = measureFootGap(a.image);
      ctx.drawImage(a.image, x - w / 2, footY - h * (1 - a.footGap), w, h);
    } else {
      ctx.font = size + "px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(a.emoji, x, footY);
    }
  }

  /* 이미지 아래쪽 투명 여백 비율(0~1): 발이 노면에 딱 붙도록 한 번만 계산 */
  function measureFootGap(img) {
    const cw = 64, ch = 48;
    const tmp = document.createElement("canvas");
    tmp.width = cw; tmp.height = ch;
    const t = tmp.getContext("2d");
    t.drawImage(img, 0, 0, cw, ch);
    let px;
    try {
      px = t.getImageData(0, 0, cw, ch).data;
    } catch (e) {
      return 0.08;   // HTML 파일을 직접 열면(file://) 픽셀을 읽을 수 없어 평균 여백 사용
    }
    for (let row = ch - 1; row >= 0; row--) {
      for (let col = 0; col < cw; col++) {
        if (px[(row * cw + col) * 4 + 3] > 40) return (ch - 1 - row) / ch;
      }
    }
    return 0;
  }

  /* 배경: 동물별 PNG가 있으면 사용, 없으면 기본 하늘+땅+산 */
  function drawBackground(c, W, H, hz) {
    const a = ANIMALS[typ];
    if (a.bgLoaded) {
      const moving = S.run && !S.clr && S.v > 1;
      const p = Math.min(1, Math.max(0, 1 - S.d / 220));            // 접근 진행도 0~1
      const zoom = 1.02 + 0.03 * p;                                 // 다가갈수록 살짝 확대
      const shake = moving ? Math.sin(performance.now() / 45) * S.v / 120 : 0;   // 노면 진동
      c.save();
      c.translate(W / 2, hz + shake);                               // 지평선 중앙 기준으로 확대
      c.scale(zoom, zoom);
      c.translate(-W / 2, -hz);
      if (moving) c.filter = "blur(" + (S.v / 70).toFixed(2) + "px)";   // 빠를수록 흐리게
      c.drawImage(a.bgImage, 0, 0, W, H);
      c.restore();                                                  // filter·확대 원래대로
      return;
    }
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
  }

  /* ---------- 차량 ----------*/
  const CAR_DIR = "asset/image/sim/";
  const CAR_W = 143, CAR_H = 107;   // 캔버스에 그릴 크기 (차체 폭 ≈ 129px)
  const CAR_BOTTOM = 105;           // 이미지 위쪽에서 타이어 바닥까지의 높이
  const CAR_IMG = {};
  [["base", "car_wagon.png"], ["brake", "car_wagon_brake.png"], ["hazard", "car_wagon_hazard.png"]]
    .forEach(([key, file]) => {
      const img = new Image();
      img.onload = () => { img.ready = true; if (S && !S.run) draw(); };
      img.src = CAR_DIR + file;
      CAR_IMG[key] = img;
    });

  function drawCar(c, cx, by) {
    const braking = S.brake;
    const blink = S.haz && Math.floor(performance.now() / 400) % 2 === 0;   // 0.4초 간격 점멸
    const x = cx - CAR_W / 2, y = by - CAR_BOTTOM;

    // 그림자 + 노면 반사광 (브레이크 = 빨강, 비상등 = 주황)
    c.save();
    c.fillStyle = "rgba(0,0,0,0.55)";
    c.beginPath();
    c.ellipse(cx, by - 1, 96, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    if (braking) roadGlow(c, cx, by - 1, 95, 12, "rgba(255,40,40,0.35)");
    if (blink) {
      roadGlow(c, cx - 51, by - 2, 32, 7, "rgba(255,170,30,0.45)");
      roadGlow(c, cx + 51, by - 2, 32, 7, "rgba(255,170,30,0.45)");
    }

    if (!CAR_IMG.base.ready) {   // 이미지가 아직 없을 때 임시 표시
      c.fillStyle = "#e5e7eb";
      c.fillRect(cx - 60, by - 53, 120, 48);
      return;
    }
    c.drawImage(CAR_IMG.base, x, y, CAR_W, CAR_H);
    if (braking && CAR_IMG.brake.ready) c.drawImage(CAR_IMG.brake, x, y, CAR_W, CAR_H);
    if (blink && CAR_IMG.hazard.ready) c.drawImage(CAR_IMG.hazard, x, y, CAR_W, CAR_H);
  }

  function roadGlow(c, x, y, rx, ry, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.save();
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  /* 도로변 시선유도봉: 도로 양쪽 가장자리 선 위에 서서 다가오며 흘러감 */
  function drawRoadside(c, W, H, hz) {
    const N = 9;                               // 한 화면에 보이는 봉 개수(한쪽)
    for (let i = 0; i < N; i++) {
      const q = (i / N + S.off) % 1;           // 0 = 멀리, 1 = 가까이
      const t = q * q;                         // 가까울수록 빠르게 (중앙선과 같은 방식)
      if (t < 0.03) continue;                  // 지평선 근처의 너무 작은 봉은 생략
      const y = hz + (H - hz) * t;             // 봉 바닥 위치
      const edge = 25 + 305 * t;               // 그 높이에서의 도로 가장자리 (도로 사다리꼴과 동일)
      const h = 4 + 46 * t, w = 1.2 + 5 * t;   // 가까울수록 크게
      [-1, 1].forEach((side) => {
        const x = W / 2 + side * edge;         // 가장자리 선 바로 위
        c.fillStyle = "#e5e7eb";               // 흰 봉
        c.fillRect(x - w / 2, y - h, w, h);
        c.fillStyle = COLOR.amber;             // 반사띠 (양쪽 같은 색)
        c.fillRect(x - w / 2, y - h, w, h * 0.22);
      });
    }
  }
  
  /* 안개: 멀수록(지평선 쪽) 짙고 가까울수록 옅게 + 천천히 흘러가는 안개 띠 */
  const FOG = "44,100,94";                 // 배경(bg_boar.png)의 안개 색
  function drawFog(c, W, H, hz) {
    // 1) 거리 안개: 도로 끝·시선유도봉·동물이 멀리서는 안개에 묻힘
    const top = hz - 40;                      // 위쪽 경계가 보이지 않게 투명에서 시작
    const g = c.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, "rgba(" + FOG + ",0)");
    g.addColorStop(0.17, "rgba(" + FOG + ",0.9)");   // 지평선 부근이 가장 짙음
    g.addColorStop(0.38, "rgba(" + FOG + ",0.58)");
    g.addColorStop(0.7, "rgba(" + FOG + ",0.3)");
    g.addColorStop(1, "rgba(" + FOG + ",0.18)");
    c.fillStyle = g;
    c.fillRect(0, top, W, H - top);

    // 2) 흘러가는 안개 띠 (시간에 따라 좌우로 천천히 이동)
    const tm = performance.now() / 1000;
    for (let i = 0; i < 4; i++) {
      const y = hz + 25 + i * 48;
      const x = ((tm * (8 + i * 3) + i * 170) % (W + 400)) - 200;
      const r = c.createRadialGradient(x, y, 0, x, y, 220);
      r.addColorStop(0, "rgba(" + FOG + ",0.22)");
      r.addColorStop(1, "rgba(" + FOG + ",0)");
      c.save();
      c.fillStyle = r;
      c.translate(x, y); c.scale(1, 0.28); c.translate(-x, -y);   // 가로로 납작한 띠
      c.fillRect(x - 220, y - 220, 440, 440);
      c.restore();
    }
  }

  function draw() {
    const c = ctx, W = 640, H = 340, hz = 120;
    const p = Math.min(1, Math.max(0, 1 - S.d / 220));

    drawBackground(c, W, H, hz);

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

     drawRoadside(c, W, H, hz);   // 추가: 도로변 시선유도봉

    c.fillStyle = "rgba(255,225,130," + (S.low ? 0.14 : 0.3) + ")";
    const bw = S.low ? 70 : 130;
    const rh = bw * 0.2;                        // 빛 끝부분이 둥글게 솟는 높이 (넓은 상향등일수록 크게)
    c.beginPath();
    c.moveTo(W / 2 - 30, 290);
    c.lineTo(W / 2 - bw, 150);
    c.ellipse(W / 2, 150, bw, rh, 0, Math.PI, Math.PI * 2);   // 끝부분: 왼쪽 → 위 → 오른쪽 반타원
    c.lineTo(W / 2 + 30, 290);
    c.fill();

        /* 동물 페이드인: FADE_START(m)부터 서서히 보이기 시작해 FADE_END(m)에서 완전히 보임 */
    const FADE_START = 150, FADE_END = 100;
    let alpha = 1 - (S.d - FADE_END) / (FADE_START - FADE_END);   // 150m → 0, 100m → 1
    alpha = Math.min(1, Math.max(0, alpha));
    alpha = alpha * alpha * (3 - 2 * alpha);                      // 부드럽게 시작하고 끝나도록 보정
    if (S.clr) alpha = Math.max(alpha, Math.min(1, S.ct * 2));    // 멀리서 멈춰 판정된 경우에도 자연스럽게 등장

    if (S.d < 220 && alpha > 0) {
      // 원근: 멀리서는 천천히, 가까워질수록 빠르게 다가오며 커짐
      // 남은 거리 0m(충돌 판정)일 때 동물 아랫부분이 차에 가려질 만큼 바짝 다가옴
      const K = 40;                                   // 원근 강도 (작을수록 막판에 급하게 다가옴)
      const s = K / (Math.max(0, S.d) + K);           // 220m → 0.15, 0m → 1
      const footY = hz + (280 - hz) * s;              // 발 위치: 지평선 → 차에 닿는 지점
      c.save();
      c.globalAlpha = alpha;                          // 이 동물에만 투명도 적용
      drawAnimal(ANIMALS[typ], W / 2 + S.ax * (150 + p * 220), footY, 110 * s);
      c.restore();                                    // 투명도 원래대로 (안개·차량에 영향 없음)
    }

    const fog = ANIMALS[typ].fog;
    if (fog) drawFog(c, W, H, hz);             // 도로·동물 위에 안개

    // 내 차 (이미지)
    drawCar(c, W / 2, 333);
    if (fog) {                                  // 차량에도 옅은 안개 막
      c.fillStyle = "rgba(" + FOG + ",0.16)";
      c.fillRect(0, 0, W, H);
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
  const brake = (v) => {
    if (!S || S.brake === v) return;
    S.brake = v;
    if (!S.run) { draw(); updateHud(); }   // 정지 화면에서도 브레이크등 반영
  };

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
  // 클릭 후 포커스를 풀어 스페이스바(브레이크)가 시작 버튼을 다시 누르지 않게 함
  $("startBtn").addEventListener("click", (e) => { e.currentTarget.blur(); start(); });
  $("animalSelect").addEventListener("change", reset);
  $("levelSelect").addEventListener("change", reset);
  $("tipToggle").addEventListener("change", () => {
    $("tipBox").hidden = !$("tipToggle").checked;
  });

  /* ---------- 초기화 ---------- */
  function init() {
    fitCanvas();
    const q = new URLSearchParams(location.search).get("animal");
    if (q && ANIMALS[q]) $("animalSelect").value = q;
    reset();
    // 웹폰트(Noto Sans KR) 로딩이 끝나면 다시 그려서 캔버스 글자도 같은 글꼴로 표시
    if (document.fonts) document.fonts.ready.then(() => { if (S && !S.run) draw(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();