const FUN_GREETINGS = [
  "أهلاً يا زعيم.. الكنيسة مستنية الهمة!",
  "نورت السيستم يا بطل، يلا نظبط المواعيد.",
  "ألو؟ فيه حجوزات جديدة ولا نرجع ننام؟",
  "شد حيلك.. القهوة عليك والسيستم علينا.",
  "دخلت برجلك اليمين.. كل الحجوزات تمام التمام."
];

const FUN_SUBTITLES = [
  "السيستم ده فاضي وبيحب الرغي.. احكيله كل الحجوزات اللي عندك.",
  "مواعيدك هنا أأمن من الباسورد اللي كاتبه في نوتة الموبايل.",
  "لما تسجل الحجز هنا، الكنيسة بتبتسم والسيرفر بيرتاح.",
  "إحنا مش بنقولك تشتغل كتير.. إحنا بنقولك سجّل الحجز وروح اشرب شاي.",
  "اللي بيسجّل الحجز أول بأول، ده بطل ومستحق كوباية شاي بلمون."
];

const BOOKING_CELEBRATIONS = [
  { emoji: "😂", text: "اتسجل يا معلم! الفايربيز ضحك من الفرحة." },
  { emoji: "💃", text: "حجز جديد نزل.. يلا بينا على رقصة النصر!" },
  { emoji: "🕺", text: "عاش يا بطل! الجدول بقى يرقص من النظام." },
  { emoji: "😄", text: "أحلى حجز ده ولا إيه؟ ابتسامة عريضة." },
  { emoji: "🥳", text: "مبروك! خدمة جديدة اتكتبت في السجل." }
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
    .fun-secret-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-inline-start: 8px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 700;
      border-radius: 999px;
      background: #e9f2ed;
      color: #194b3a;
      border: 1px dashed #276451;
      vertical-align: middle;
      animation: fun-secret-pulse 2.2s ease-in-out infinite;
    }
    @keyframes fun-secret-pulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.07) translateY(-1px); }
    }
    .fun-heading-poke {
      animation: fun-heading-wiggle 0.35s ease;
    }
    @keyframes fun-heading-wiggle {
      0%, 100% { transform: translateX(0) rotate(0deg); }
      30% { transform: translateX(-4px) rotate(-1.5deg); }
      70% { transform: translateX(4px) rotate(1.5deg); }
    }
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
    .fun-celebration {
      position: fixed;
      bottom: 24px;
      left: 50%;
      z-index: 10000;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 18px;
      border-radius: 999px;
      background: #194b3a;
      color: #f6f7f3;
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.22);
      font-size: 14px;
      font-weight: 700;
      transform: translate(-50%, 24px) scale(0.92);
      opacity: 0;
      transition: transform 0.28s cubic-bezier(0.2, 1.25, 0.4, 1), opacity 0.22s ease;
      pointer-events: none;
      max-width: min(92vw, 440px);
    }
    .fun-celebration.show {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
    .fun-dance-emoji {
      font-size: 30px;
      line-height: 1;
      display: inline-block;
      animation: fun-dance 0.55s ease-in-out infinite;
    }
    @keyframes fun-dance {
      0%, 100% { transform: translateY(0) rotate(0deg) scale(1); }
      25% { transform: translateY(-7px) rotate(-14deg) scale(1.12); }
      50% { transform: translateY(0) rotate(0deg) scale(1); }
      75% { transform: translateY(-7px) rotate(14deg) scale(1.12); }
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
let celebrationTimer = null;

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

function showBookingCelebration(churchName = "") {
  ensureFunStyles();
  const item = pickRandom(BOOKING_CELEBRATIONS);
  let card = document.getElementById("fun-celebration");
  if (!card) {
    card = document.createElement("div");
    card.id = "fun-celebration";
    card.className = "fun-celebration";
    card.setAttribute("role", "status");
    card.setAttribute("aria-live", "polite");

    const emojiSpan = document.createElement("span");
    emojiSpan.className = "fun-dance-emoji";
    const textSpan = document.createElement("span");
    textSpan.className = "fun-celebration-text";
    card.append(emojiSpan, textSpan);
    document.body.append(card);
  }

  card.querySelector(".fun-dance-emoji").textContent = item.emoji;
  const suffix = churchName ? ` (${churchName})` : "";
  card.querySelector(".fun-celebration-text").textContent = `${item.text}${suffix}`;

  card.classList.remove("show");
  requestAnimationFrame(() => card.classList.add("show"));
  clearTimeout(celebrationTimer);
  celebrationTimer = setTimeout(() => {
    card.classList.remove("show");
  }, 3200);
  launchConfetti(22);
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
  if (!heading || heading.dataset.funEggReady === "1") return;
  heading.dataset.funEggReady = "1";

  const badge = document.createElement("span");
  badge.className = "fun-secret-badge";
  badge.textContent = "✨ 3×";
  badge.title = "دوس 3 مرات ورا بعض";
  heading.append(badge);

  let clicks = 0;
  let resetTimer = null;
  heading.style.cursor = "pointer";

  heading.addEventListener("click", () => {
    clicks += 1;
    clearTimeout(resetTimer);

    heading.classList.remove("fun-heading-poke");
    void heading.offsetWidth;
    heading.classList.add("fun-heading-poke");

    resetTimer = setTimeout(() => {
      clicks = 0;
      badge.textContent = "✨ 3×";
    }, 1400);

    if (clicks < 3) {
      const left = 3 - clicks;
      badge.textContent = `✨ ${left} كمان`;
      return;
    }

    clicks = 0;
    badge.textContent = "🎉 فتح!";
    launchConfetti(18);
    showFunToast(pickRandom(EASTER_MESSAGES), 3400);
    setTimeout(() => {
      if (clicks === 0) badge.textContent = "✨ 3×";
    }, 1600);
  });
}

function setupNewBookingCelebration() {
  const form = document.querySelector("#booking-form");
  const formTitle = document.querySelector("#form-title");
  const formNotice = document.querySelector("#form-notice");
  if (!form || !formNotice) return;

  form.addEventListener("submit", () => {
    const isEditing = (formTitle?.textContent || "").includes("تعديل");
    if (isEditing) return;

    const churchName = String(form.elements.church?.value || "").trim();
    const agesChecked = form.querySelectorAll('input[name="ages"]:checked').length;
    if (!churchName || agesChecked === 0) return;

    let fired = false;
    const triggerIfSaved = () => {
      if (fired) return;
      const msg = (formNotice.textContent || "").trim();
      if (!msg) return;
      if (formNotice.classList.contains("error") || /تعذر|فشل|رفضت/.test(msg)) {
        fired = true;
        observer.disconnect();
        clearTimeout(safetyTimer);
        return;
      }
      if (/تم حفظ|أوفلاين|نقل/.test(msg)) {
        fired = true;
        observer.disconnect();
        clearTimeout(safetyTimer);
        showBookingCelebration(churchName);
      }
    };

    const observer = new MutationObserver(triggerIfSaved);
    observer.observe(formNotice, { childList: true, characterData: true, subtree: true, attributes: true });

    const safetyTimer = setTimeout(() => {
      observer.disconnect();
    }, 8000);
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
  ensureFunStyles();
  randomizeSubtitle();
  setupTitleEasterEgg();
  setupNewBookingCelebration();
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
