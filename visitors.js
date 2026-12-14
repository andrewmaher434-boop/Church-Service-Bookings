import { firebaseConfig } from "./firebase-config.js";

const status = document.querySelector("#visitor-status");
const count = document.querySelector("#visitor-booking-count");
const list = document.querySelector("#visitor-booking-list");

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
    const bookings = snapshot.docs
      .map((bookingDoc) => bookingDoc.data())
      .sort((first, second) =>
        first.date.localeCompare(second.date) ||
        first.time.localeCompare(second.time) ||
        first.church.localeCompare(second.church, "ar")
      );

    list.replaceChildren();
    count.textContent = `${bookings.length} ${bookings.length === 1 ? "خدمة" : "خدمات"}`;
    if (bookings.length === 0) {
      showStatus("لا توجد خدمات محجوزة حاليًا.");
      return;
    }

    for (const booking of bookings) {
      const row = document.createElement("tr");
      row.append(
        createCell(booking.church),
        createCell(booking.date),
        createCell(booking.time),
        createCell(Array.isArray(booking.ages) ? booking.ages.join("، ") : "")
      );
      list.append(row);
    }
    showStatus("الخدمات المحجوزة مرتبة حسب التاريخ والميعاد.");
  } catch (error) {
    showStatus(`تعذر تحميل الخدمات: ${error.message}`, true);
  }
}

loadPublicBookings();
