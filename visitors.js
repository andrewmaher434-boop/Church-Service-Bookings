import { firebaseConfig } from "./firebase-config.js";

const status = document.querySelector("#visitor-status");
const count = document.querySelector("#visitor-booking-count");
const list = document.querySelector("#visitor-booking-list");
const monthFilter = document.querySelector("#visitor-month-filter");
let bookings = [];

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value || "—";
  return cell;
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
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
    !selectedMonth || booking.date.slice(5, 7) === selectedMonth
  );
  list.replaceChildren();
  count.textContent = selectedMonth
    ? `${filtered.length} ${filtered.length === 1 ? "خدمة" : "خدمات"} في الشهر المحدد`
    : `${filtered.length} ${filtered.length === 1 ? "خدمة" : "خدمات"}`;
  if (filtered.length === 0) {
    showStatus(selectedMonth
      ? "لا توجد خدمات محجوزة في هذا الشهر."
      : "لا توجد خدمات محجوزة حاليًا.");
    return;
  }

  for (const booking of filtered) {
    const row = document.createElement("tr");
    if (booking.completed === true) row.classList.add("completed-row");
    const churchCell = createCell(booking.church);
    if (booking.completed === true) {
      const completedLabel = document.createElement("span");
      completedLabel.className = "completion-label";
      completedLabel.textContent = "تمت";
      churchCell.append(completedLabel);
    }
    row.append(
      churchCell,
      createCell(booking.date),
      createCell(booking.time),
      createCell(Array.isArray(booking.ages) ? booking.ages.join("، ") : "")
    );
    list.append(row);
  }
  showStatus("الخدمات المحجوزة مرتبة حسب التاريخ والميعاد.");
}

monthFilter.addEventListener("change", renderBookings);
loadPublicBookings();
