import { firebaseConfig } from "./firebase-config.js";

const statusEl = document.querySelector("#visitor-status");
const countEl = document.querySelector("#visitor-booking-count");
const listEl = document.querySelector("#visitor-booking-list");
const monthFilter = document.querySelector("#visitor-month-filter");
let bookings = [];

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value || "—";
  return cell;
}

function showStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle("error", isError);
}

function getLocalTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
      .map((bookingDoc) => bookingDoc.data())
      .sort((first, second) =>
        first.date.localeCompare(second.date) ||
        first.time.localeCompare(second.time) ||
        first.church.localeCompare(second.church, "ar")
      );

    renderBookings();
  } catch (error) {
    showStatus(`تعذر تحميل الخدمات: ${error.message}`, true);
  }
}

function renderBookings() {
  const selectedMonth = monthFilter.value;
  const filtered = bookings.filter((booking) =>
    !selectedMonth || (booking.date && booking.date.slice(5, 7) === selectedMonth)
  );
  listEl.replaceChildren();
  countEl.textContent = selectedMonth
    ? `${filtered.length} ${filtered.length === 1 ? "خدمة" : "خدمات"} في الشهر المحدد`
    : `${filtered.length} ${filtered.length === 1 ? "خدمة" : "خدمات"}`;
  if (filtered.length === 0) {
    showStatus(selectedMonth
      ? "لا توجد خدمات محجوزة في هذا الشهر."
      : "لا توجد خدمات محجوزة حاليًا.");
    return;
  }

  const today = getLocalTodayString();
  for (const booking of filtered) {
    const row = document.createElement("tr");
    const isDone = booking.completed === true;
    const isOverdue = !isDone && booking.date && booking.date < today;
    if (isDone) row.classList.add("completed-row");
    else if (isOverdue) row.classList.add("overdue-row");

    const churchCell = createCell(booking.church);
    const badge = document.createElement("span");
    badge.className = "time-badge";
    if (isDone) {
      badge.classList.add("badge-done");
      badge.textContent = "تمت";
    } else if (isOverdue) {
      badge.classList.add("badge-overdue");
      badge.textContent = "متأخرة";
    } else {
      badge.classList.add("badge-upcoming");
      badge.textContent = "قادمة";
    }
    churchCell.append(badge);

    row.append(
      churchCell,
      createCell(booking.date),
      createCell(booking.time),
      createCell(Array.isArray(booking.ages) ? booking.ages.join("، ") : "")
    );
    listEl.append(row);
  }
  showStatus("الخدمات المحجوزة مرتبة حسب التاريخ والميعاد.");
}

monthFilter.addEventListener("change", renderBookings);
loadPublicBookings();
