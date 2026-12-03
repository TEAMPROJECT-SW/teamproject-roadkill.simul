/**
 * Wild Road 기록 조회 페이지 (records.html)
 * - common.js의 getWildRoadRecords()로 localStorage 기록을 읽어 화면을 구성
 * - 요약 카드(총 플레이/성공률/최고 점수), 대처 능력 분석, 필터·정렬 가능한 기록 목록
 *
 * 기록 형식 (common.js DEFAULT_RECORDS와 동일, 시뮬레이션 페이지도 같은 형식으로 저장)
 *   { date: "2026.11.27 오후 10:56", animal: "고라니", difficulty: "쉬움",
 *     result: "성공" | "충돌", score: 1100, speed: 19 }
 */

(() => {
  const DIFFICULTY_ORDER = ["쉬움", "보통", "어려움", "익스트림"];
  const DIFFICULTY_CLASS = {
    "쉬움": "level-easy",
    "보통": "level-normal",
    "어려움": "level-hard",
    "익스트림": "level-extreme"
  };
  // 등급 산출 시 평균 점수 만점 기준
  const SCORE_REFERENCE = 1500;
  const GRADES = [
    { min: 90, grade: "S", comment: "완벽한 방어운전! 어떤 돌발 상황에도 침착하게 대처합니다." },
    { min: 80, grade: "A", comment: "훌륭해요. 대부분의 상황을 안정적으로 대처하고 있습니다." },
    { min: 65, grade: "B", comment: "양호합니다. 취약한 동물의 대처법을 조금 더 익혀 보세요." },
    { min: 50, grade: "C", comment: "주의가 필요해요. 감속과 하향등 전환을 더 빠르게 해 보세요." },
    { min: 0, grade: "D", comment: "위험합니다. 도감에서 대처 수칙부터 다시 복습해 보세요." }
  ];

  const $ = (id) => document.getElementById(id);
  const numberFormat = new Intl.NumberFormat("ko-KR");

  /* ---------------- 데이터 처리 ---------------- */

  // "2026.11.27 오후 10:56" 형식을 타임스탬프로 변환 (정렬용)
  function parseRecordDate(text) {
    const match = /(\d{4})\.(\d{1,2})\.(\d{1,2})\s*(오전|오후)?\s*(\d{1,2}):(\d{2})/.exec(text || "");
    if (!match) {
      const fallback = Date.parse(text);
      return Number.isNaN(fallback) ? 0 : fallback;
    }
    const [, y, m, d, meridiem, h, min] = match;
    let hour = Number(h) % 12;
    if (meridiem === "오후") hour += 12;
    if (!meridiem) hour = Number(h);
    return new Date(Number(y), Number(m) - 1, Number(d), hour, Number(min)).getTime();
  }

  // 저장소 값이 손상되었거나 시뮬레이션에서 형식이 조금 달라도 안전하게 정리
  function normalizeRecords(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r) => r && typeof r === "object")
      .map((r, index) => ({
        id: index,
        date: String(r.date ?? "-"),
        timestamp: parseRecordDate(r.date),
        animal: String(r.animal ?? "미상"),
        difficulty: String(r.difficulty ?? "-"),
        result: r.result === "성공" ? "성공" : "충돌",
        score: Number(r.score) || 0,
        speed: Number(r.speed) || 0
      }));
  }

  function average(values) {
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0;
  }

  function calcSummary(records) {
    const total = records.length;
    const successCount = records.filter((r) => r.result === "성공").length;
    const successRate = total ? (successCount / total) * 100 : 0;
    const best = records.reduce((top, r) => (!top || r.score > top.score ? r : top), null);
    const avgScore = average(records.map((r) => r.score));
    const avgSpeed = average(records.map((r) => r.speed));
    return { total, successCount, crashCount: total - successCount, successRate, best, avgScore, avgSpeed };
  }

  function calcGrade(summary) {
    if (!summary.total) return null;
    const scoreRatio = Math.min(summary.avgScore / SCORE_REFERENCE, 1) * 100;
    const index = summary.successRate * 0.7 + scoreRatio * 0.3;
    return GRADES.find((g) => index >= g.min);
  }

  function calcAnimalStats(records) {
    const map = new Map();
    records.forEach((r) => {
      const stat = map.get(r.animal) || { animal: r.animal, plays: 0, success: 0 };
      stat.plays += 1;
      if (r.result === "성공") stat.success += 1;
      map.set(r.animal, stat);
    });
    return [...map.values()]
      .map((s) => ({ ...s, rate: (s.success / s.plays) * 100 }))
      .sort((a, b) => b.plays - a.plays || a.animal.localeCompare(b.animal, "ko"));
  }

  /* ---------------- 렌더링 ---------------- */

  function renderSummary(summary) {
    $("totalPlays").textContent = numberFormat.format(summary.total);
    $("totalPlaysDesc").textContent = summary.total
      ? `성공 ${summary.successCount}회 · 충돌 ${summary.crashCount}회`
      : "아직 기록이 없습니다";

    const rate = Math.round(summary.successRate);
    $("successRate").textContent = rate;
    $("successRateBar").setAttribute("aria-valuenow", String(rate));
    // 다음 프레임에 너비를 적용해 채워지는 애니메이션이 보이도록 처리
    requestAnimationFrame(() => {
      $("successRateFill").style.width = `${rate}%`;
    });

    const best = summary.best;
    $("bestScore").textContent = best ? numberFormat.format(best.score) : "0";
    $("bestScoreDesc").textContent = best
      ? `${best.animal} · ${best.difficulty} · ${best.date}`
      : "-";
  }

  function renderAnalysis(summary, records) {
    const grade = calcGrade(summary);
    const badge = $("safetyGrade");
    badge.textContent = grade ? grade.grade : "-";
    badge.dataset.grade = grade ? grade.grade : "-";
    badge.setAttribute("aria-label", grade ? `종합 안전 등급 ${grade.grade}` : "등급 없음");
    $("gradeComment").textContent = grade
      ? grade.comment
      : "시뮬레이션을 플레이하면 등급이 산출됩니다.";
    $("avgScore").textContent = numberFormat.format(Math.round(summary.avgScore));
    $("avgSpeed").textContent = summary.avgSpeed.toFixed(1);
    $("crashCount").textContent = summary.crashCount;

    const list = $("animalBars");
    list.replaceChildren();
    const stats = calcAnimalStats(records);

    if (!stats.length) {
      const empty = document.createElement("li");
      empty.className = "animal-empty";
      empty.textContent = "아직 분석할 기록이 없습니다.";
      list.append(empty);
    }

    stats.forEach((s) => {
      const rate = Math.round(s.rate);
      const item = document.createElement("li");

      const head = document.createElement("div");
      head.className = "animal-bar-head";
      const name = document.createElement("strong");
      name.textContent = s.animal;
      const detail = document.createElement("span");
      detail.textContent = `${rate}% · ${s.success}/${s.plays}회 성공`;
      head.append(name, detail);

      const bar = document.createElement("div");
      bar.className = "progress";
      bar.setAttribute("role", "progressbar");
      bar.setAttribute("aria-label", `${s.animal} 성공률`);
      bar.setAttribute("aria-valuemin", "0");
      bar.setAttribute("aria-valuemax", "100");
      bar.setAttribute("aria-valuenow", String(rate));
      const fill = document.createElement("span");
      fill.className = `progress-fill${rate < 60 ? " is-low" : ""}`;
      bar.append(fill);
      requestAnimationFrame(() => {
        fill.style.width = `${rate}%`;
      });

      item.append(head, bar);
      list.append(item);
    });

    // 가장 취약한 동물 (충돌 기록이 있는 동물 중 성공률 최저)
    const weakest = stats
      .filter((s) => s.success < s.plays)
      .sort((a, b) => a.rate - b.rate || b.plays - a.plays)[0];
    const tip = $("weakTip");
    tip.hidden = !weakest;
    if (weakest) {
      const text = $("weakTipText");
      const strong = document.createElement("strong");
      strong.textContent = weakest.animal;
      text.replaceChildren(
        "가장 취약한 동물은 ",
        strong,
        ` 입니다. (충돌 ${weakest.plays - weakest.success}회)`
      );
    }
  }

  function fillSelect(select, values) {
    const current = select.value;
    select.querySelectorAll("option:not([value='all'])").forEach((o) => o.remove());
    values.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.append(option);
    });
    select.value = values.includes(current) ? current : "all";
  }

  function renderFilterOptions(records) {
    const animals = [...new Set(records.map((r) => r.animal))].sort((a, b) => a.localeCompare(b, "ko"));
    const difficulties = [...new Set(records.map((r) => r.difficulty))].sort((a, b) => {
      const ia = DIFFICULTY_ORDER.indexOf(a);
      const ib = DIFFICULTY_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    fillSelect($("filterAnimal"), animals);
    fillSelect($("filterDifficulty"), difficulties);
  }

  function getVisibleRecords(records) {
    const animal = $("filterAnimal").value;
    const difficulty = $("filterDifficulty").value;
    const result = $("filterResult").value;
    const sort = $("sortOrder").value;

    const filtered = records.filter(
      (r) =>
        (animal === "all" || r.animal === animal) &&
        (difficulty === "all" || r.difficulty === difficulty) &&
        (result === "all" || r.result === result)
    );

    const sorters = {
      latest: (a, b) => b.timestamp - a.timestamp,
      oldest: (a, b) => a.timestamp - b.timestamp,
      score: (a, b) => b.score - a.score || b.timestamp - a.timestamp,
      speed: (a, b) => a.speed - b.speed || b.timestamp - a.timestamp
    };
    return filtered.sort(sorters[sort] || sorters.latest);
  }

  function createCell(label, text, className) {
    const td = document.createElement("td");
    td.dataset.label = label; // 모바일 카드형 목록의 항목 이름
    if (className) td.className = className;
    if (text instanceof Node) td.append(text);
    else td.textContent = text;
    return td;
  }

  function createTag(text, className) {
    const span = document.createElement("span");
    span.className = `tag ${className}`;
    span.textContent = text;
    return span;
  }

  function renderTable(records, best) {
    const visible = getVisibleRecords(records);
    const body = $("recordsBody");
    body.replaceChildren();

    visible.forEach((r) => {
      const row = document.createElement("tr");
      const isBest = best && r.id === best.id;
      if (isBest) row.classList.add("is-best");

      const scoreCell = document.createElement("span");
      scoreCell.textContent = `${numberFormat.format(r.score)}점`;
      if (isBest) {
        const mark = document.createElement("span");
        mark.className = "best-mark";
        mark.textContent = "BEST";
        scoreCell.append(mark);
      }

      row.append(
        createCell("일시", r.date, "cell-date"),
        createCell("동물", r.animal),
        createCell("난이도", createTag(r.difficulty, `tag-level ${DIFFICULTY_CLASS[r.difficulty] || ""}`)),
        createCell("결과", createTag(r.result, r.result === "성공" ? "tag-success" : "tag-crash")),
        createCell("점수", scoreCell, "num cell-score"),
        createCell("속도", `${r.speed}km/h`, "num")
      );
      body.append(row);
    });

    const hasRecords = records.length > 0;
    $("emptyState").hidden = visible.length > 0;
    $("emptyTitle").textContent = hasRecords ? "조건에 맞는 기록이 없습니다" : "아직 플레이 기록이 없습니다";
    $("emptyDesc").textContent = hasRecords
      ? "필터 조건을 바꿔 보세요."
      : "첫 시뮬레이션을 플레이하고 대처 능력을 확인해 보세요.";
    $("listCount").textContent = hasRecords ? `전체 ${records.length}건 중 ${visible.length}건 표시` : "";
    $("clearRecordsBtn").disabled = !hasRecords;
  }

  /* ---------------- 초기화 ---------------- */

  function render() {
    const records = normalizeRecords(getWildRoadRecords());
    const summary = calcSummary(records);
    renderSummary(summary);
    renderAnalysis(summary, records);
    renderFilterOptions(records);
    renderTable(records, summary.best);
    return { records, summary };
  }

  document.addEventListener("DOMContentLoaded", () => {
    let state = render();

    const form = $("filterForm");
    form.addEventListener("change", () => renderTable(state.records, state.summary.best));
    form.addEventListener("submit", (e) => e.preventDefault());
    // reset 이벤트는 값이 초기화되기 전에 발생하므로 다음 틱에 다시 그림
    form.addEventListener("reset", () => {
      setTimeout(() => renderTable(state.records, state.summary.best));
    });

    $("clearRecordsBtn").addEventListener("click", () => {
      if (!confirm("저장된 시뮬레이션 기록을 모두 삭제할까요? 삭제 후에는 되돌릴 수 없습니다.")) return;
      localStorage.setItem(WILD_ROAD_STORAGE_KEY, JSON.stringify([]));
      state = render();
    });

    // 다른 탭(시뮬레이션 페이지)에서 기록이 추가되면 자동 갱신
    window.addEventListener("storage", (e) => {
      if (e.key === WILD_ROAD_STORAGE_KEY) state = render();
    });
  });
})();
