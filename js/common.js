/**
 * Wild Road 공통 JavaScript
 * - 모바일 네비게이션 토글
 * - 기획서 기반 초기 더미 기록(localStorage) 세팅 (기록 조회/시뮬레이션 페이지 공용)
 */

const WILD_ROAD_STORAGE_KEY = "wildRoadRecords";

const DEFAULT_RECORDS = [
  {
    date: "2026.11.27 오후 10:56",
    animal: "고라니",
    difficulty: "쉬움",
    result: "성공",
    score: 1100,
    speed: 19
  },
  {
    date: "2026.11.27 오후 10:42",
    animal: "멧돼지",
    difficulty: "보통",
    result: "성공",
    score: 1350,
    speed: 24
  },
  {
    date: "2026.11.26 오후 09:15",
    animal: "너구리",
    difficulty: "쉬움",
    result: "성공",
    score: 980,
    speed: 15
  },
  {
    date: "2026.11.26 오후 08:50",
    animal: "고라니",
    difficulty: "어려움",
    result: "충돌",
    score: 420,
    speed: 68
  },
  {
    date: "2026.11.25 오후 11:10",
    animal: "노루",
    difficulty: "보통",
    result: "성공",
    score: 1240,
    speed: 21
  }
];

function initDefaultRecords() {
  if (!localStorage.getItem(WILD_ROAD_STORAGE_KEY)) {
    localStorage.setItem(WILD_ROAD_STORAGE_KEY, JSON.stringify(DEFAULT_RECORDS));
  }
}

function getWildRoadRecords() {
  initDefaultRecords();
  try {
    return JSON.parse(localStorage.getItem(WILD_ROAD_STORAGE_KEY)) || [];
  } catch (e) {
    return DEFAULT_RECORDS;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initDefaultRecords();

  const menuBtn = document.getElementById("mobileMenuBtn");
  const globalNav = document.getElementById("globalNav");

  if (menuBtn && globalNav) {
    menuBtn.addEventListener("click", () => {
      const isOpen = globalNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(isOpen));
    });
  }
});