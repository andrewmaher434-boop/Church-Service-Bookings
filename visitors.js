import { firebaseConfig } from "./firebase-config.js";

const statusEl = document.querySelector("#visitor-status");
const countEl = document.querySelector("#visitor-booking-count");
const listEl = document.querySelector("#visitor-booking-list");
const monthFilter = document.querySelector("#visitor-month-filter");
const RLM = "\u200F";

const PUBLIC_CACHE_KEY = "church-service-public-bookings-cache-v1";
const PUBLIC_CACHE_META_KEY = "church-service-public-bookings-cache-meta-v1";
const SHARED_BOOKINGS_CACHE_KEY = "church-bookings-cache-v1";

let bookings = [];
let lastLoadedFromCache = false;
let lastCacheSavedAt = null;

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value && String(value).trim() ? String(value).trim() : "—";
  return cell;
}

function showStatus(message, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function formatTime12Hour(timeStr) {
  if (!timeStr || typeof timeStr !== "string") return "—";
  const cleaned = timeStr
    .replace(/[\u200e\u200f]/g, "")
    .replace(/\bAM\b/gi, "ص")
    .replace(/\bPM\b/gi, "م")
    .trim();

  const match = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(ص|م))?$/);
  if (!match) return cleaned || "—";

  let hours = Number(match[1]);
  const minutes = match[2];
  const explicitPeriod = match[3] || "";

  if (Number.isNaN(hours) || hours < 0 || hours > 23) return cleaned;

  let period = explicitPeriod;
  if (!period) {
    period = hours >= 12 ? "م" : "ص";
  }

  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${RLM}${hour12}:${minutes} ${period}`;
}

function ensureTableHeaders() {
  const table = listEl?.closest("table");
  const headerRow = table?.querySelector("thead tr");
  if (!headerRow) return;

  if (!headerRow.querySelector('th[data-col="area"]')) {
    const areaTh = document.createElement("th");
    areaTh.dataset.col = "area";
    areaTh.textContent = "المنطقة / العنوان";
    const cells = Array.from(headerRow.children);
    const churchTh = cells.find((th) => th.textContent.trim().includes("الكنيسة"));
    if (churchTh && churchTh.nextSibling) {
      headerRow.insertBefore(areaTh, churchTh.nextSibling);
    } else {
      headerRow.append(areaTh);
    }
  }

  if (!headerRow.querySelector('th[data-col="notes"]')) {
    const notesTh = document.createElement("th");
    notesTh.dataset.col = "notes";
    notesTh.textContent = "الملاحظات";
    headerRow.append(notesTh);
  }
}

function sortBookings(items) {
  return [...items].sort((first, second) =>
    (first.date || "").localeCompare(second.date || "") ||
    (first.time || "").localeCompare(second.time || "") ||
    (first.church || "").localeCompare(second.church || "", "ar")
  );
}

function readSharedFallbackBookings() {
  try {
    const raw = JSON.parse(localStorage.getItem(SHARED_BOOKINGS_CACHE_KEY) || "null");
    const list = Array.isArray(raw?.bookings) ? raw.bookings : [];
    if (!list.length) return null;
    return list
      .filter((b) => b && b.completed !== true && b.status !== "تم")
      .map((b) => ({
        id: b.id,
        church: b.church,
        area: b.area || "",
        date: b.date,
        time: b.time,
        ages: Array.isArray(b.ages) ? b.ages : [],
        notes: b.notes || "",
        completed: false
      }));
  } catch (_) {
    return null;
  }
}

function savePublicCache(items) {
  try {
    if (!Array.isArray(items) || items.length === 0) return;
    const savedAt = Date.now();
    localStorage.setItem(PUBLIC_CACHE_KEY, JSON.stringify(items));
    localStorage.setItem(PUBLIC_CACHE_META_KEY, String(savedAt));
    lastCacheSavedAt = savedAt;
  } catch (_) {}
}

function loadPublicCache() {
  try {
    const raw = localStorage.getItem(PUBLIC_CACHE_KEY);
    const savedAt = Number(localStorage.getItem(PUBLIC_CACHE_META_KEY) || 0) || null;
    lastCacheSavedAt = savedAt;

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const filtered = parsed.filter((booking) => booking && booking.completed !== true);
        if (filtered.length > 0) return filtered;
      }
    }

    return readSharedFallbackBookings();
  } catch (_) {
    return readSharedFallbackBookings();
  }
}

function formatCacheTime(timestamp) {
  if (!timestamp) return "";
  try {
    return new Date(timestamp).toLocaleString("ar-EG", {
      dateStyle: "short",
      timeStyle: "short"
    });
  } catch (_) {
    return "";
  }
}

async function loadPublicBookings() {
  const cached = loadPublicCache();
  if (cached && cached.length > 0 && bookings.length === 0) {
    bookings = sortBookings(cached);
    lastLoadedFromCache = true;
    renderBookings();
  }

  if (!navigator.onLine) {
    if (cached && cached.length > 0) {
      bookings = sortBookings(cached);
      lastLoadedFromCache = true;
      renderBookings();
    } else {
      showStatus("أنت غير متصل بالإنترنت ولا توجد نسخة محفوظة محليًا.", true);
    }
    return;
  }

  try {
    const [appModule, firestoreModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js")
    ]);
    const app = appModule.getApps().length ? appModule.getApps()[0] : appModule.initializeApp(firebaseConfig);
    const db = firestoreModule.getFirestore(app);
    const snapshot = await firestoreModule.getDocs(
      firestoreModule.collection(db, "publicBookings")
    );
    const freshBookings = snapshot.docs
      .map((bookingDoc) => ({ id: bookingDoc.id, ...bookingDoc.data() }))
      .filter((booking) => booking.completed !== true);

    if (freshBookings.length > 0) {
      bookings = sortBookings(freshBookings);
      lastLoadedFromCache = false;
      savePublicCache(bookings);
    } else if (cached && cached.length > 0) {
      bookings = sortBookings(cached);
      lastLoadedFromCache = true;
    } else {
      bookings = [];
      lastLoadedFromCache = false;
    }
    renderBookings();
  } catch (error) {
    if (cached && cached.length > 0) {
      bookings = sortBookings(cached);
      lastLoadedFromCache = true;
      renderBookings();
      const timeLabel = formatCacheTime(lastCacheSavedAt);
      showStatus(
        timeLabel
          ? `تعذر التحديث المباشر؛ يتم عرض نسخة محفوظة أوفلاين (آخر تحديث: ${timeLabel}).`
          : "تعذر التحديث المباشر؛ يتم عرض نسخة محفوظة أوفلاين.",
        true
      );
    } else {
      showStatus(`تعذر تحميل الخدمات: ${error.message}`, true);
    }
  }
}

function renderBookings() {
  ensureTableHeaders();
  const selectedMonth = monthFilter?.value || "";
  const filtered = bookings.filter((booking) =>
    !selectedMonth || (booking.date && booking.date.slice(5, 7) === selectedMonth)
  );
  listEl.replaceChildren();
  if (countEl) {
    countEl.textContent = selectedMonth
      ? `${filtered.length} ${filtered.length === 1 ? "خدمة" : "خدمات"} في الشهر المحدد`
      : `${filtered.length} ${filtered.length === 1 ? "خدمة" : "خدمات"}`;
  }
  if (filtered.length === 0) {
    showStatus(
      selectedMonth
        ? "لا توجد خدمات محجوزة في هذا الشهر."
        : "لا توجد خدمات محجوزة حاليًا.",
      !navigator.onLine && lastLoadedFromCache
    );
    return;
  }

  for (const booking of filtered) {
    const row = document.createElement("tr");
    const agesText = Array.isArray(booking.ages) ? booking.ages.join("، ") : "";
    row.append(
      createCell(booking.church),
      createCell(booking.area),
      createCell(booking.date),
      createCell(formatTime12Hour(booking.time)),
      createCell(agesText),
      createCell(booking.notes)
    );
    listEl.append(row);
  }

  if (!navigator.onLine && lastLoadedFromCache) {
    const timeLabel = formatCacheTime(lastCacheSavedAt);
    showStatus(
      timeLabel
        ? `وضع أوفلاين: عرض نسخة محفوظة (آخر تحديث: ${timeLabel}).`
        : "وضع أوفلاين: عرض نسخة محفوظة.",
      true
    );
  } else {
    showStatus("الخدمات المحجوزة مرتبة حسب التاريخ والميعاد.");
  }
}

monthFilter?.addEventListener("change", renderBookings);
window.addEventListener("online", () => {
  loadPublicBookings();
});
window.addEventListener("offline", () => {
  renderBookings();
});
loadPublicBookings();
