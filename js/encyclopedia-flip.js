/**
 * encyclopedia-flip.js — 도감 동물 이미지 뒤집기 카드
 * - 기본: 일러스트(asset/image/animal/<이름>.png)
 * - 클릭(또는 Enter/Space): 종이가 뒤집히듯 회전하며 실사 사진(asset/image/real_animal/<이름>.png) 표시
 * - HTML은 그대로 두고, .animal-img-box 안의 <img> 경로에서 실사 사진 경로를 자동으로 만듭니다.
 * - 필요한 스타일도 이 파일이 함께 넣어 줍니다(encyclopedia.css 수정 불필요).
 */
(function () {
  "use strict";

  const ILLUST_DIR = "asset/image/animal/";
  const REAL_DIR = "asset/image/real_animal/";

  const STYLE = `
    .animal-img-box.flip-card {
      position: relative;
      overflow: visible;            /* 회전할 때 모서리가 잘리지 않도록 */
      background: none;
      border: none;
      perspective: 1200px;          /* 원근감: 값이 작을수록 입체감이 강함 */
      cursor: pointer;
      outline: none;
    }
    .flip-card .flip-inner {
      position: relative;
      width: 100%;
      height: 100%;
      border-radius: 12px;
      transform-style: preserve-3d;
      transition: transform 0.7s cubic-bezier(0.4, 0.2, 0.2, 1);
    }
    .flip-card.flipped .flip-inner { transform: rotateY(180deg); }
    .flip-card:hover .flip-inner { box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35); }
    .flip-card .flip-face {
      position: absolute;
      inset: 0;
      border-radius: 12px;
      overflow: hidden;
      background: var(--bg-sub, #121619);
      border: 1px solid var(--border-color, #2a353d);
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
    }
    .flip-card .flip-back { transform: rotateY(180deg); }
    .flip-card .flip-face img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .flip-card .flip-hint {
      position: absolute;
      right: 10px;
      bottom: 10px;
      padding: 4px 10px;
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--text-secondary, #cbd5e1);
      background: rgba(11, 17, 32, 0.72);
      border: 1px solid rgba(52, 211, 153, 0.35);
      border-radius: 999px;
      pointer-events: none;
    }
    .flip-card:focus-visible .flip-inner {
      outline: 2px solid var(--accent-mint-light, #34d399);
      outline-offset: 3px;
      border-radius: 12px;
    }
    @media (prefers-reduced-motion: reduce) {
      .flip-card .flip-inner { transition: none; }
    }
  `;

  function addStyle() {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  function makeFace(cls, src, alt, hint) {
    const face = document.createElement("div");
    face.className = "flip-face " + cls;
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt;
    const tag = document.createElement("span");
    tag.className = "flip-hint";
    tag.textContent = hint;
    face.append(img, tag);
    return face;
  }

  function setupBox(box) {
    const img = box.querySelector("img");
    if (!img) return;

    const illustSrc = img.getAttribute("src");
    const realSrc = illustSrc.replace(ILLUST_DIR, REAL_DIR);
    const name = img.getAttribute("alt") || "동물";

    const inner = document.createElement("div");
    inner.className = "flip-inner";
    inner.append(
      makeFace("flip-front", illustSrc, name + " 일러스트", "↻ 실사 사진 보기"),
      makeFace("flip-back", realSrc, name + " 실사 사진", "↻ 일러스트 보기")
    );
    box.replaceChildren(inner);

    box.classList.add("flip-card");
    box.setAttribute("role", "button");
    box.setAttribute("tabindex", "0");
    box.setAttribute("aria-pressed", "false");
    box.setAttribute("aria-label", name + " 이미지 뒤집기 (일러스트 / 실사 사진)");

    const flip = () => {
      const on = box.classList.toggle("flipped");
      box.setAttribute("aria-pressed", String(on));
    };
    box.addEventListener("click", flip);
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        flip();
      }
    });
  }

  function init() {
    addStyle();
    document.querySelectorAll(".animal-img-box").forEach(setupBox);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
