import { firebaseConfig } from "./firebase-config.js";

const statusEl = document.querySelector("#visitor-status");
const countEl = document.querySelector("#visitor-booking-count");
const listEl = document.querySelector("#visitor-booking-list");
const monthFilter = document.querySelector("#visitor-month-filter");
const RLM = "\u200F";
let bookings = [];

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

async function loadPublicBookings() {
  try {
    const [appModule, firestoreModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js")
    ]);
    const app = appModule.initializeApp(firebaseConfig);
    const db = firestoreModule.getFirestore(app);
    const snapshot = await firestoreModule.getDocs(
      firestoreModule.collection(db, "publicBookings")
    );
    bookings = snapshot.docs
      .map((bookingDoc) => ({ id: bookingDoc.id, ...bookingDoc.data() }))
      .filter((booking) => booking.completed !== true)
      .sort((first, second) =>
        (first.date || "").localeCompare(second.date || "") ||
        (first.time || "").localeCompare(second.time || "") ||
        (first.church || "").localeCompare(second.church || "", "ar")
      );

    renderBookings();
  } catch (error) {
    showStatus(`تعذر تحميل الخدمات: ${error.message}`, true);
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
    showStatus(selectedMonth
      ? "لا توجد خدمات محجوزة في هذا الشهر."
      : "لا توجد خدمات محجوزة حاليًا.");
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
  showStatus("الخدمات المحجوزة مرتبة حسب التاريخ والميعاد.");
}

monthFilter?.addEventListener("change", renderBookings);
loadPublicBookings();
