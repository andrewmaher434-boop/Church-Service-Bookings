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
const ACCESS_KEY = "church-service-bookings-access";
const ACCESS_CODE = "2026";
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
const loginScreen = document.querySelector("#login-screen");
const loginForm = document.querySelector("#login-form");
const loginInput = document.querySelector("#access-code");
const loginNotice = document.querySelector("#login-notice");
const appContent = document.querySelector("#app-content");
const lockButton = document.querySelector("#lock-button");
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
let auth;
let db;
let isUnlocked = false;
let firebaseInitialized = false;
let unsubscribeBookings = null;
let bookings = [];
let editingId = null;
let isReady = false;
let syncingUid = null;
let signingIn = false;
let firebaseModules;

function showLogin() {
  isUnlocked = false;
  unsubscribeBookings?.();
  unsubscribeBookings = null;
  syncingUid = null;
  isReady = false;
  bookings = [];
  list.replaceChildren();
  count.textContent = "";
  resetForm();
  search.value = "";
  loginInput.value = "";
  loginNotice.textContent = "";
  loginScreen.hidden = false;
  appContent.hidden = true;
  localStorage.removeItem(ACCESS_KEY);
  loginInput.focus();
}

async function showApp() {
  isUnlocked = true;
  localStorage.setItem(ACCESS_KEY, "true");
  loginScreen.hidden = true;
  appContent.hidden = false;
  if (!firebaseInitialized) {
    try {
      if (!firebaseModules) {
        const [appModule, authModule, firestoreModule] = await Promise.all([
          import("https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js"),
          import("https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js"),
          import("https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js")
        ]);
        firebaseModules = { ...appModule, ...authModule, ...firestoreModule };
      }
      if (!isUnlocked) return;
      const app = firebaseModules.initializeApp(firebaseConfig);
      auth = firebaseModules.getAuth(app);
      db = firebaseModules.getFirestore(app);
      firebaseInitialized = true;
      firebaseModules.onAuthStateChanged(auth, handleAuthState);
    } catch (error) {
      if (isUnlocked) showConnectionStatus(`تعذر تحميل مكتبات قاعدة البيانات: ${error.message}`, true);
    }
  } else if (auth.currentUser) {
    handleAuthState(auth.currentUser);
  }
}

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
    await firebaseModules.deleteDoc(firebaseModules.doc(db, "bookings", id));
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
    : firebaseModules.doc(firebaseModules.collection(db, "bookings")).id;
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
    const batch = firebaseModules.writeBatch(db);
    for (const booking of legacyBookings.slice(offset, offset + 500)) {
      batch.set(firebaseModules.doc(db, "bookings", booking.id), {
        ...booking,
        createdAt: firebaseModules.serverTimestamp()
      });
    }
    await batch.commit();
  }
  localStorage.setItem(MIGRATION_KEY, "true");
  localStorage.removeItem(STORAGE_KEY);
}

function watchBookings() {
  if (!isUnlocked) return;
  const bookingsQuery = firebaseModules.query(
    firebaseModules.collection(db, "bookings"),
    firebaseModules.orderBy("createdAt", "desc")
  );
  unsubscribeBookings?.();
  unsubscribeBookings = firebaseModules.onSnapshot(bookingsQuery, (snapshot) => {
    if (!isUnlocked) return;
    bookings = snapshot.docs.map((bookingDoc) => ({
      ...bookingDoc.data(),
      id: bookingDoc.id
    }));
    isReady = true;
    showConnectionStatus("متصل بقاعدة البيانات؛ الحجوزات مشتركة بين زوار التطبيق.");
    renderBookings();
  }, (error) => {
    if (!isUnlocked) return;
    isReady = false;
    showConnectionStatus(`تعذر تحميل الحجوزات: ${error.message}`, true);
    renderBookings();
  });
}

async function handleAuthState(user) {
  if (!isUnlocked) return;
  if (!user) {
    if (signingIn) return;
    signingIn = true;
    try {
      await firebaseModules.signInAnonymously(auth);
    } catch (error) {
      signingIn = false;
      if (isUnlocked) showConnectionStatus(`تعذر تسجيل الدخول إلى قاعدة البيانات: ${error.message}`, true);
    }
    return;
  }
  signingIn = false;
  if (syncingUid === user.uid) return;
  syncingUid = user.uid;
  showConnectionStatus("جارٍ تجهيز الحجوزات المشتركة...");
  try {
    await migrateLocalBookings();
  } catch (error) {
    if (isUnlocked) showNotice(`تعذر نقل الحجوزات المحفوظة سابقًا: ${error.message}`, true);
  }
  if (!isUnlocked) return;
  watchBookings();
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (loginInput.value.trim() !== ACCESS_CODE) {
    loginNotice.textContent = "الرمز السري غير صحيح.";
    loginInput.select();
    return;
  }
  showApp();
});

lockButton.addEventListener("click", showLogin);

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
    id: editingId || firebaseModules.doc(firebaseModules.collection(db, "bookings")).id,
    church: data.get("church").trim(),
    phone: data.get("phone").trim(),
    date: data.get("date"),
    time: data.get("time"),
    bookedBy: data.get("bookedBy").trim(),
    ages,
    createdAt: existingBooking?.createdAt || firebaseModules.serverTimestamp()
  };
  const wasEditing = editingId !== null;
  try {
    await firebaseModules.setDoc(firebaseModules.doc(db, "bookings", booking.id), booking);
    resetForm();
    showNotice(wasEditing ? "تم تحديث الحجز بنجاح." : "تم حفظ الحجز بنجاح.");
  } catch (error) {
    showNotice(`تعذر حفظ الحجز: ${error.message}`, true);
  }
});

cancelEdit.addEventListener("click", resetForm);
search.addEventListener("input", renderBookings);

if (localStorage.getItem(ACCESS_KEY) === "true") {
  showApp();
} else {
  showLogin();
}
