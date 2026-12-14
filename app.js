import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD_WEK1H3Chm9SkCumA4FTm36Xeb6FKO1Y",
  authDomain: "church-service-bookings.firebaseapp.com",
  projectId: "church-service-bookings",
  storageBucket: "church-service-bookings.firebasestorage.app",
  messagingSenderId: "916524874616",
  appId: "1:916524874616:web:3edecfc13a30f087d3668d"
};
const STORAGE_KEY = "church-service-bookings";
const MIGRATION_KEY = "church-service-bookings-firebase-migrated";
const AGE_OPTIONS = [
  "كيجي",
  "حضانة",
  "أولى ابتدائي",
  "ثانية ابتدائي",
  "ثالثة ابتدائي",
  "رابعة ابتدائي",
  "ندوات خامسة وسادسة أولاد",
  "خامسة وسادسة بنات",
  "ندوة أهالي"
];
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const form = document.querySelector("#booking-form");
const formTitle = document.querySelector("#form-title");
const notice = document.querySelector("#form-notice");
const connectionStatus = document.querySelector("#connection-status");
const list = document.querySelector("#booking-list");
const search = document.querySelector("#search");
const count = document.querySelector("#booking-count");
const emptyState = document.querySelector("#empty-state");
const cancelEdit = document.querySelector("#cancel-edit");
const phoneInput = document.querySelector("#phone");
let bookings = [];
let editingId = null;
let isReady = false;
let syncingUid = null;
let signingIn = false;

phoneInput.addEventListener("input", () => {
  const digitsOnly = phoneInput.value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[^0-9]/g, "");
  if (phoneInput.value !== digitsOnly) phoneInput.value = digitsOnly;
});

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("error", isError);
}

function showConnectionStatus(message, isError = false) {
  connectionStatus.textContent = message;
  connectionStatus.classList.toggle("error", isError);
}

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value || "—";
  return cell;
}

function renderBookings() {
  const queryText = search.value.trim().toLocaleLowerCase("ar");
  const filtered = bookings.filter((booking) =>
    [booking.church, booking.phone, booking.bookedBy]
      .some((value) => value.toLocaleLowerCase("ar").includes(queryText))
  );
  list.replaceChildren();
  count.textContent = `${bookings.length} ${bookings.length === 1 ? "حجز" : "حجوزات"}`;
  emptyState.hidden = filtered.length !== 0;
  emptyState.textContent = !isReady
    ? "جارٍ تحميل الحجوزات..."
    : bookings.length === 0
      ? "لا توجد حجوزات مسجلة حتى الآن."
      : "لا توجد نتائج مطابقة للبحث.";

  for (const booking of filtered) {
    const row = document.createElement("tr");
    row.append(
      createCell(booking.church),
      createCell(booking.phone),
      createCell(booking.date),
      createCell(booking.time),
      createCell(booking.bookedBy),
      createCell(booking.ages.join("، "))
    );

    const actions = document.createElement("td");
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "row-action";
    edit.textContent = "تعديل";
    edit.setAttribute("aria-label", `تعديل حجز ${booking.church}`);
    edit.addEventListener("click", () => startEditing(booking));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "row-action delete";
    remove.textContent = "حذف";
    remove.setAttribute("aria-label", `حذف حجز ${booking.church}`);
    remove.addEventListener("click", () => deleteBooking(booking.id));
    actions.append(edit, remove);
    row.append(actions);
    list.append(row);
  }
}

function resetForm() {
  form.reset();
  editingId = null;
  formTitle.textContent = "إضافة حجز جديد";
  form.querySelector('button[type="submit"]').textContent = "حفظ الحجز";
  cancelEdit.hidden = true;
  showNotice("");
}

function startEditing(booking) {
  if (!isReady) return;
  editingId = booking.id;
  form.elements.church.value = booking.church;
  form.elements.phone.value = booking.phone;
  form.elements.date.value = booking.date;
  form.elements.time.value = booking.time;
  form.elements.bookedBy.value = booking.bookedBy;
  form.querySelectorAll('input[name="ages"]').forEach((input) => {
    input.checked = booking.ages.includes(input.value);
  });
  formTitle.textContent = "تعديل الحجز";
  form.querySelector('button[type="submit"]').textContent = "حفظ التعديلات";
  cancelEdit.hidden = false;
  showNotice("");
  form.elements.church.focus();
}

async function deleteBooking(id) {
  const booking = bookings.find((item) => item.id === id);
  if (!isReady || !booking || !window.confirm(`هل تريد حذف حجز ${booking.church}؟`)) return;
  try {
    await deleteDoc(doc(db, "bookings", id));
    if (editingId === id) resetForm();
  } catch (error) {
    showNotice(`تعذر حذف الحجز: ${error.message}`, true);
  }
}

function normalizeLegacyBooking(booking) {
  if (!booking || typeof booking !== "object" || Array.isArray(booking)) {
    throw new Error("يوجد حجز محلي بصيغة غير صحيحة.");
  }
  const id = typeof booking.id === "string" && booking.id
    ? booking.id
    : doc(collection(db, "bookings")).id;
  if (id.length > 128 || id.includes("/")) {
    throw new Error("يوجد حجز محلي بمعرّف غير صالح.");
  }
  const normalized = {
    id,
    church: booking.church,
    phone: booking.phone,
    date: booking.date,
    time: booking.time,
    bookedBy: booking.bookedBy,
    ages: Array.isArray(booking.ages)
      ? booking.ages.map((age) => ({
          "ابتدائي ١": "أولى ابتدائي",
          "ابتدائي ٢": "ثانية ابتدائي"
        }[age] || age))
      : []
  };
  if (
    ![normalized.church, normalized.phone, normalized.date, normalized.time, normalized.bookedBy]
      .every((value) => typeof value === "string") ||
    normalized.ages.length === 0 ||
    normalized.ages.some((age) => !AGE_OPTIONS.includes(age))
  ) {
    throw new Error("يوجد حجز محلي لا يطابق البيانات المطلوبة، ولم يتم نقله.");
  }
  return normalized;
}

async function migrateLocalBookings() {
  if (localStorage.getItem(MIGRATION_KEY) === "true") return;
  const saved = localStorage.getItem(STORAGE_KEY);
  const parsed = saved ? JSON.parse(saved) : [];
  if (!Array.isArray(parsed)) {
    throw new Error("تعذر قراءة الحجوزات المحلية بصيغة صحيحة، ولم يتم نقلها.");
  }
  const legacyBookings = parsed.map(normalizeLegacyBooking);
  for (let offset = 0; offset < legacyBookings.length; offset += 500) {
    const batch = writeBatch(db);
    for (const booking of legacyBookings.slice(offset, offset + 500)) {
      batch.set(doc(db, "bookings", booking.id), {
        ...booking,
        createdAt: serverTimestamp()
      });
    }
    await batch.commit();
  }
  localStorage.setItem(MIGRATION_KEY, "true");
  localStorage.removeItem(STORAGE_KEY);
}

function watchBookings() {
  const bookingsQuery = query(collection(db, "bookings"), orderBy("createdAt", "desc"));
  onSnapshot(bookingsQuery, (snapshot) => {
    bookings = snapshot.docs.map((bookingDoc) => ({
      ...bookingDoc.data(),
      id: bookingDoc.id
    }));
    isReady = true;
    showConnectionStatus("متصل بقاعدة البيانات؛ الحجوزات مشتركة بين زوار التطبيق.");
    renderBookings();
  }, (error) => {
    isReady = false;
    showConnectionStatus(`تعذر تحميل الحجوزات: ${error.message}`, true);
    renderBookings();
  });
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    if (signingIn) return;
    signingIn = true;
    try {
      await signInAnonymously(auth);
    } catch (error) {
      signingIn = false;
      showConnectionStatus(`تعذر تسجيل الدخول إلى قاعدة البيانات: ${error.message}`, true);
    }
    return;
  }
  if (syncingUid === user.uid) return;
  syncingUid = user.uid;
  showConnectionStatus("جارٍ تجهيز الحجوزات المشتركة...");
  try {
    await migrateLocalBookings();
  } catch (error) {
    showNotice(`تعذر نقل الحجوزات المحفوظة سابقًا: ${error.message}`, true);
  }
  watchBookings();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isReady) {
    showNotice("انتظر حتى يتم الاتصال بقاعدة البيانات.", true);
    return;
  }
  const data = new FormData(form);
  const ages = data.getAll("ages");
  if (ages.length === 0) {
    showNotice("اختر مرحلة عمرية واحدة على الأقل.", true);
    form.querySelector('input[name="ages"]').focus();
    return;
  }

  const existingBooking = bookings.find((booking) => booking.id === editingId);
  if (editingId && !existingBooking) {
    showNotice("تعذر العثور على الحجز الذي تريد تعديله.", true);
    return;
  }
  const booking = {
    id: editingId || doc(collection(db, "bookings")).id,
    church: data.get("church").trim(),
    phone: data.get("phone").trim(),
    date: data.get("date"),
    time: data.get("time"),
    bookedBy: data.get("bookedBy").trim(),
    ages,
    createdAt: existingBooking?.createdAt || serverTimestamp()
  };
  const wasEditing = editingId !== null;
  try {
    await setDoc(doc(db, "bookings", booking.id), booking);
    resetForm();
    showNotice(wasEditing ? "تم تحديث الحجز بنجاح." : "تم حفظ الحجز بنجاح.");
  } catch (error) {
    showNotice(`تعذر حفظ الحجز: ${error.message}`, true);
  }
});

cancelEdit.addEventListener("click", resetForm);
search.addEventListener("input", renderBookings);
renderBookings();
