const FUN_GREETINGS = [
  "أهلاً يا زعيم.. الكنيسة مستنية الهمة!",
  "نورت السيستم يا بطل، يلا نظبط المواعيد.",
  "ألو؟ فيه حجوزات جديدة ولا نرجع ننام؟",
  "شد حيلك.. القهوة عليك والسيستم علينا.",
  "دخلت برجلك اليمين.. كل الحجوزات تمام التمام."
];

const FUN_SUBTITLES = [
  "سجل يلي مستني ايه.. مفيش وقت للتفكير.",
  "يا رب ما تنساش تسجل رقم التليفون المرة دي.",
  "لو نسيت حجز.. إحنا مش مسؤولين.",
  "مواعيد مضبوطة = خدمة رايقة."
];

const EASTER_MESSAGES = [
  "إنت بتدوس هنا ليه؟ روح سجل الحجوزات!",
  "اكتشفت الزر السري.. الجائزة: حجز إضافي ببلاش.",
  "تمام يا ريس، العداد شغال بس مفيش كشري."
];

function ensureFunStyles() {
  if (document.getElementById("fun-touch-style")) return;
  const style = document.createElement("style");
  style.id = "fun-touch-style";
  style.textContent = `
    .fun-toast {
      position: fixed;
      top: 18px;
      inset-inline-start: 18px;
      z-index: 9999;
      max-width: min(92vw, 380px);
      background: #194b3a;
      color: #f6f7f3;
      padding: 12px 16px;
      border-radius: 14px;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
      font-size: 14px;
      line-height: 1.5;
      opacity: 0;
      transform: translateY(-10px);
      transition: opacity 0.25s ease, transform 0.25s ease;
      pointer-events: none;
    }
    .fun-toast.show {
      opacity: 1;
      transform: translateY(0);
    }
    .fun-confetti-piece {
      position: fixed;
      top: -14px;
      z-index: 9998;
      width: 9px;
      height: 14px;
      border-radius: 2px;
      pointer-events: none;
      animation: fun-confetti-fall var(--dur, 1200ms) linear forwards;
    }
    @keyframes fun-confetti-fall {
      0% {
        transform: translate3d(0, 0, 0) rotate(0deg);
        opacity: 1;
      }
      100% {
        transform: translate3d(var(--drift, 0px), 102vh, 0) rotate(var(--spin, 540deg));
        opacity: 0;
      }
    }
  `;
  document.head.append(style);
}

let toastTimer = null;

function showFunToast(message, durationMs = 3600) {
  ensureFunStyles();
  let toast = document.getElementById("fun-toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "fun-toast";
    toast.className = "fun-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    document.body.append(toast);
  }
  toast.textContent = message;
  requestAnimationFrame(() => toast.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, durationMs);
}

function launchConfetti(count = 28) {
  ensureFunStyles();
  const colors = ["#276451", "#d9822b", "#2f7a9e", "#c94a4a", "#e0b341"];
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    piece.className = "fun-confetti-piece";
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.background = colors[i % colors.length];
    piece.style.setProperty("--drift", `${(Math.random() - 0.5) * 180}px`);
    piece.style.setProperty("--spin", `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540)}deg`);
    piece.style.setProperty("--dur", `${950 + Math.random() * 650}ms`);
    document.body.append(piece);
    piece.addEventListener("animationend", () => piece.remove(), { once: true });
  }
}

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function randomizeSubtitle() {
  const subtitle = document.querySelector(".header .subtitle");
  if (!subtitle || subtitle.dataset.funApplied === "1") return;
  subtitle.dataset.funApplied = "1";
  subtitle.textContent = pickRandom(FUN_SUBTITLES);
}

function setupTitleEasterEgg() {
  const heading = document.querySelector(".header h1");
  if (!heading) return;
  let clicks = 0;
  let resetTimer = null;
  heading.style.cursor = "pointer";
  heading.addEventListener("click", () => {
    clicks += 1;
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => {
      clicks = 0;
    }, 900);
    if (clicks >= 3) {
      clicks = 0;
      showFunToast(pickRandom(EASTER_MESSAGES), 3400);
    }
  });
}

function setupCompletionCelebration() {
  document.addEventListener("change", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    if (!target.classList.contains("status-select")) return;
    if (target.value === "تم") {
      launchConfetti(32);
      showFunToast("عاش يا بطل.. خدمة كمان خلصت.", 3000);
    }
  });
}

function greetWhenUnlocked() {
  const appContent = document.querySelector("#app-content");
  if (!appContent || appContent.hidden) return false;
  if (sessionStorage.getItem("fun-greeted-session") === "1") return true;
  sessionStorage.setItem("fun-greeted-session", "1");

  const activeCount = Number(document.querySelector("#active-tab-count")?.textContent || "0");
  const contextLine =
    activeCount === 0
      ? "مفيش حاجة متأخرة، عيش حياتك."
      : `عندك ${activeCount} حجز شغال حالياً.`;
  showFunToast(`${pickRandom(FUN_GREETINGS)} ${contextLine}`, 4200);
  return true;
}

function initFunTouch() {
  randomizeSubtitle();
  setupTitleEasterEgg();
  setupCompletionCelebration();

  if (greetWhenUnlocked()) return;

  const observer = new MutationObserver(() => {
    if (greetWhenUnlocked()) {
      observer.disconnect();
    }
  });
  observer.observe(document.body, {
    attributes: true,
    subtree: true,
    attributeFilter: ["hidden"]
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initFunTouch, { once: true });
} else {
  initFunTouch();
}
