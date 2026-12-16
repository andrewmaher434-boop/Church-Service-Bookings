import { firebaseConfig } from "./firebase-config.js";

const STORAGE_KEY = "church-service-bookings";
const MIGRATION_KEY = "church-service-bookings-firebase-migrated";
const PUBLIC_SYNC_KEY = "church-service-bookings-public-synced-v2";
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
const PRIMARY_AGES = [
  "أولى ابتدائي",
  "ثانية ابتدائي",
  "ثالثة ابتدائي",
  "رابعة ابتدائي"
];
const SEMINAR_AGES = [
  "ندوات خامسة وسادسة أولاد",
  "خامسة وسادسة بنات",
  "ندوة أهالي"
];
const STATUS_OPTIONS = ["قيد التنفيذ", "تم", "مؤجل"];
const CONFLICT_WINDOW_MINUTES = 180;

const appContent = document.querySelector("#app-content");
const authStatus = document.querySelector("#auth-status");
const authNotice = document.querySelector("#auth-notice");
const lockButton = document.querySelector("#lock-button");
const form = document.querySelector("#booking-form");
const formTitle = document.querySelector("#form-title");
const notice = document.querySelector("#form-notice");
const connectionStatus = document.querySelector("#connection-status");
const list = document.querySelector("#booking-list");
const search = document.querySelector("#search");
const monthFilter = document.querySelector("#month-filter");
const sortOrder = document.querySelector("#sort-order");
const count = document.querySelector("#booking-count");
const emptyState = document.querySelector("#empty-state");
const cancelEdit = document.querySelector("#cancel-edit");
const phoneInput = document.querySelector("#phone");
const selectPrimaryBtn = document.querySelector("#select-primary");
const selectSeminarsBtn = document.querySelector("#select-seminars");
const clearAgesBtn = document.querySelector("#clear-ages");
const conflictAlert = document.querySelector("#conflict-alert");
const conflictMessage = document.querySelector("#conflict-message");
const conflictList = document.querySelector("#conflict-list");
const confirmConflictSaveBtn = document.querySelector("#confirm-conflict-save");
const dismissConflictBtn = document.querySelector("#dismiss-conflict");
const exportCsvBtn = document.querySelector("#export-csv");
const printTableBtn = document.querySelector("#print-table");

let auth;
let db;
let isUnlocked = false;
let currentUserIsAdmin = false;
let unsubscribeBookings = null;
let bookings = [];
let editingId = null;
let isReady = false;
let syncingUid = null;
let firebaseModules;
let pendingConflictBooking = null;
let pendingConflictWasEditing = false;

function returnToLogin() {
  isUnlocked = false;
  unsubscribeBookings?.();
  unsubscribeBookings = null;
  syncingUid = null;
  currentUserIsAdmin = false;
  isReady = false;
  bookings = [];
  list.replaceChildren();
  count.textContent = "";
  resetForm();
  search.value = "";
  window.location.replace("index.html");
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

function normalizeStatus(booking) {
  if (STATUS_OPTIONS.includes(booking.status)) return booking.status;
  return booking.completed === true ? "تم" : "قيد التنفيذ";
}

function getLocalTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getTemporalState(booking) {
  const status = normalizeStatus(booking);
  if (status === "تم") return "done";
  const today = getLocalTodayString();
  if (!booking.date) return "upcoming";
  if (booking.date < today) return "overdue";
  return "upcoming";
}

function parseTimeToMinutes(timeStr) {
  if (typeof timeStr !== "string" || !/^\d{2}:\d{2}$/.test(timeStr)) return null;
  const [hours, minutes] = timeStr.split(":").map(Number);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function findConflictingBookings(candidate) {
  if (!candidate.date) return [];
  const candidateMinutes = parseTimeToMinutes(candidate.time);
  return bookings.filter((item) => {
    if (item.id === candidate.id) return false;
    if (normalizeStatus(item) === "مؤجل") return false;
    if (item.date !== candidate.date) return false;
    const itemMinutes = parseTimeToMinutes(item.time);
    if (candidateMinutes === null || itemMinutes === null) return true;
    return Math.abs(candidateMinutes - itemMinutes) <= CONFLICT_WINDOW_MINUTES;
  });
}

function hideConflictAlert() {
  conflictAlert.hidden = true;
  conflictMessage.textContent = "";
  conflictList.replaceChildren();
  pendingConflictBooking = null;
  pendingConflictWasEditing = false;
}

function showConflictAlert(conflicts, booking, wasEditing) {
  pendingConflictBooking = booking;
  pendingConflictWasEditing = wasEditing;
  conflictMessage.textContent = `تنبيه: يوجد ${conflicts.length} حجز قريب في نفس التاريخ (${booking.date}). راجع المواعيد قبل الحفظ:`;
  conflictList.replaceChildren();
  for (const item of conflicts) {
    const li = document.createElement("li");
    li.textContent = `${item.church} — الساعة ${item.time || "غير محدد"} (${normalizeStatus(item)})`;
    conflictList.append(li);
  }
  conflictAlert.hidden = false;
  conflictAlert.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function setAgesSelection(values) {
  const targetSet = new Set(values);
  form.querySelectorAll('input[name="ages"]').forEach((input) => {
    input.checked = targetSet.has(input.value);
  });
}

function getSortedBookings(items) {
  const mode = sortOrder.value;
  const copy = [...items];
  if (mode === "date-asc") {
    return copy.sort((a, b) =>
      (a.date || "").localeCompare(b.date || "") ||
      (a.time || "").localeCompare(b.time || "") ||
      (a.church || "").localeCompare(b.church || "", "ar")
    );
  }
  if (mode === "date-desc") {
    return copy.sort((a, b) =>
      (b.date || "").localeCompare(a.date || "") ||
      (b.time || "").localeCompare(a.time || "") ||
      (a.church || "").localeCompare(b.church || "", "ar")
    );
  }
  return copy;
}

function getFilteredBookings() {
  const queryText = search.value.trim().toLocaleLowerCase("ar");
  const selectedMonth = monthFilter.value;
  const filtered = bookings.filter((booking) => {
    const statusText = normalizeStatus(booking);
    const matchesSearch = !queryText || [
      booking.church,
      booking.phone,
      booking.bookedBy,
      booking.notes || "",
      statusText
    ].some((value) => String(value).toLocaleLowerCase("ar").includes(queryText));
    const matchesMonth = !selectedMonth || (booking.date && booking.date.slice(5, 7) === selectedMonth);
    return matchesSearch && matchesMonth;
  });
  return getSortedBookings(filtered);
}

function renderBookings() {
  const selectedMonth = monthFilter.value;
  const filtered = getFilteredBookings();
  list.replaceChildren();
  count.textContent = selectedMonth
    ? `${filtered.length} ${filtered.length === 1 ? "حجز" : "حجوزات"} في الشهر المحدد`
    : `${filtered.length} ${filtered.length === 1 ? "حجز" : "حجوزات"}`;
  emptyState.hidden = filtered.length !== 0;
  emptyState.textContent = !isReady
    ? "جارٍ تحميل الحجوزات..."
    : filtered.length === 0 && selectedMonth
      ? "لا توجد حجوزات في هذا الشهر."
      : bookings.length === 0
      ? "لا توجد حجوزات مسجلة حتى الآن."
      : "لا توجد نتائج مطابقة للبحث.";

  for (const booking of filtered) {
    const statusValue = normalizeStatus(booking);
    const temporalState = getTemporalState(booking);
    const row = document.createElement("tr");
    if (statusValue === "تم") row.classList.add("completed-row");
    else if (statusValue === "مؤجل") row.classList.add("postponed-row");
    else if (temporalState === "overdue") row.classList.add("overdue-row");
    else row.classList.add("upcoming-row");

    const churchCell = createCell("");
    const churchDetails = document.createElement("span");
    churchDetails.textContent = booking.church || "—";
    churchCell.append(churchDetails);

    const timeBadge = document.createElement("span");
    timeBadge.className = "time-badge";
    if (statusValue === "تم") {
      timeBadge.classList.add("badge-done");
      timeBadge.textContent = "تمت";
    } else if (statusValue === "مؤجل") {
      timeBadge.classList.add("badge-postponed");
      timeBadge.textContent = "مؤجل";
    } else if (temporalState === "overdue") {
      timeBadge.classList.add("badge-overdue");
      timeBadge.textContent = "متأخرة";
    } else {
      timeBadge.classList.add("badge-upcoming");
      timeBadge.textContent = "قادمة";
    }
    churchCell.append(timeBadge);

    const statusCell = createCell("");
    const statusSelect = document.createElement("select");
    statusSelect.className = "status-select";
    statusSelect.setAttribute("aria-label", `حالة حجز ${booking.church}`);
    for (const optionValue of STATUS_OPTIONS) {
      const option = document.createElement("option");
      option.value = optionValue;
      option.textContent = optionValue;
      option.selected = optionValue === statusValue;
      statusSelect.append(option);
    }
    statusSelect.addEventListener("change", () =>
      updateBookingStatus(booking, statusSelect.value, statusSelect)
    );
    statusCell.append(statusSelect);

    row.append(
      churchCell,
      createCell(booking.phone),
      createCell(booking.date),
      createCell(booking.time),
      createCell(booking.bookedBy),
      createCell(Array.isArray(booking.ages) ? booking.ages.join("، ") : ""),
      statusCell,
      createCell(booking.notes)
    );

    const actions = document.createElement("td");
    actions.className = "no-print";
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

function buildFirestoreBookingDoc(booking) {
  const statusValue = normalizeStatus(booking);
  return {
    id: booking.id,
    church: booking.church,
    phone: booking.phone,
    date: booking.date,
    time: booking.time,
    bookedBy: booking.bookedBy,
    ages: booking.ages,
    completed: statusValue === "تم",
    createdAt: booking.createdAt || firebaseModules.serverTimestamp()
  };
}

async function updateBookingStatus(booking, newStatus, selectEl) {
  const prevStatus = normalizeStatus(booking);
  if (!isReady || !STATUS_OPTIONS.includes(newStatus)) {
    selectEl.value = prevStatus;
    return;
  }
  const completed = newStatus === "تم";
  selectEl.disabled = true;
  try {
    const updated = { ...booking, status: newStatus, completed };
    const batch = firebaseModules.writeBatch(db);
    batch.set(
      firebaseModules.doc(db, "bookings", booking.id),
      buildFirestoreBookingDoc(updated)
    );
    batch.set(
      firebaseModules.doc(db, "publicBookings", booking.id),
      toPublicBooking(updated),
      { merge: true }
    );
    await batch.commit();
    showNotice(`تم تحديث حالة حجز ${booking.church} إلى «${newStatus}».`);
  } catch (error) {
    selectEl.value = prevStatus;
    showNotice(`تعذر تحديث حالة الخدمة: ${error.message}`, true);
  } finally {
    selectEl.disabled = false;
  }
}

function resetForm() {
  form.reset();
  form.elements.status.value = "قيد التنفيذ";
  editingId = null;
  formTitle.textContent = "إضافة حجز جديد";
  form.querySelector('button[type="submit"]').textContent = "حفظ الحجز";
  cancelEdit.hidden = true;
  hideConflictAlert();
  showNotice("");
}

function startEditing(booking) {
  if (!isReady) return;
  editingId = booking.id;
  form.elements.church.value = booking.church || "";
  form.elements.phone.value = booking.phone || "";
  form.elements.date.value = booking.date || "";
  form.elements.time.value = booking.time || "";
  form.elements.bookedBy.value = booking.bookedBy || "";
  form.elements.status.value = normalizeStatus(booking);
  form.elements.notes.value = booking.notes || "";
  setAgesSelection(Array.isArray(booking.ages) ? booking.ages : []);
  hideConflictAlert();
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
    const batch = firebaseModules.writeBatch(db);
    batch.delete(firebaseModules.doc(db, "bookings", id));
    batch.delete(firebaseModules.doc(db, "publicBookings", id));
    await batch.commit();
    if (editingId === id) resetForm();
  } catch (error) {
    showNotice(`تعذر حذف الحجز: ${error.message}`, true);
  }
}

function toPublicBooking(booking) {
  const statusValue = normalizeStatus(booking);
  return {
    id: booking.id,
    church: booking.church,
    date: booking.date,
    time: booking.time,
    ages: booking.ages,
    completed: statusValue === "تم"
  };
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
    status: "قيد التنفيذ",
    notes: "",
    completed: false,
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
  for (let offset = 0; offset < legacyBookings.length; offset += 250) {
    const batch = firebaseModules.writeBatch(db);
    for (const booking of legacyBookings.slice(offset, offset + 250)) {
      batch.set(firebaseModules.doc(db, "bookings", booking.id), {
        ...buildFirestoreBookingDoc(booking),
        createdAt: firebaseModules.serverTimestamp()
      });
      batch.set(
        firebaseModules.doc(db, "publicBookings", booking.id),
        toPublicBooking(booking)
      );
    }
    await batch.commit();
  }
  localStorage.setItem(MIGRATION_KEY, "true");
  localStorage.removeItem(STORAGE_KEY);
}

async function syncPublicBookings(user) {
  const token = await user.getIdTokenResult();
  currentUserIsAdmin = token.claims.role === "admin";
  if (!currentUserIsAdmin) return;

  const syncKey = `${PUBLIC_SYNC_KEY}:${user.uid}`;
  if (localStorage.getItem(syncKey) === "true") return;

  const snapshot = await firebaseModules.getDocs(
    firebaseModules.collection(db, "bookings")
  );
  for (let offset = 0; offset < snapshot.docs.length; offset += 500) {
    const batch = firebaseModules.writeBatch(db);
    for (const bookingDoc of snapshot.docs.slice(offset, offset + 500)) {
      const booking = { ...bookingDoc.data(), id: bookingDoc.id };
      batch.set(
        firebaseModules.doc(db, "publicBookings", booking.id),
        toPublicBooking(booking)
      );
    }
    await batch.commit();
  }
  localStorage.setItem(syncKey, "true");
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
    const prevById = new Map(bookings.map((b) => [b.id, b]));
    bookings = snapshot.docs.map((bookingDoc) => {
      const raw = bookingDoc.data();
      const prev = prevById.get(bookingDoc.id);
      const status = STATUS_OPTIONS.includes(raw.status)
        ? raw.status
        : prev?.status || (raw.completed === true ? "تم" : "قيد التنفيذ");
      const notes = typeof raw.notes === "string" ? raw.notes : (prev?.notes || "");
      return {
        ...raw,
        id: bookingDoc.id,
        status,
        notes
      };
    });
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
  if (!user) {
    returnToLogin();
    return;
  }
  if (!user.email) {
    try {
      await firebaseModules.signOut(auth);
    } catch (error) {
      authNotice.textContent = `تعذر إنهاء جلسة الدخول القديمة: ${error.message}`;
    }
    returnToLogin();
    return;
  }
  isUnlocked = true;
  authStatus.hidden = true;
  appContent.hidden = false;
  if (syncingUid === user.uid) return;
  syncingUid = user.uid;
  showConnectionStatus("جارٍ تجهيز الحجوزات المشتركة...");
  try {
    await migrateLocalBookings();
  } catch (error) {
    if (isUnlocked) showNotice(`تعذر نقل الحجوزات المحفوظة سابقًا: ${error.message}`, true);
  }
  try {
    await syncPublicBookings(user);
  } catch (error) {
    if (isUnlocked) showNotice(`تعذر تجهيز جدول الزوار: ${error.message}`, true);
  }
  if (!isUnlocked) return;
  watchBookings();
}

async function commitBooking(booking, wasEditing) {
  try {
    const batch = firebaseModules.writeBatch(db);
    batch.set(
      firebaseModules.doc(db, "bookings", booking.id),
      buildFirestoreBookingDoc(booking)
    );
    batch.set(
      firebaseModules.doc(db, "publicBookings", booking.id),
      toPublicBooking(booking)
    );
    await batch.commit();
    resetForm();
    showNotice(wasEditing ? "تم تحديث الحجز بنجاح." : "تم حفظ الحجز بنجاح.");
  } catch (error) {
    showNotice(`تعذر حفظ الحجز: ${error.message}`, true);
  }
}

function exportFilteredCsv() {
  const rows = getFilteredBookings();
  const headers = [
    "الكنيسة",
    "التليفون",
    "تاريخ الخدمة",
    "المعاد",
    "الحاجز",
    "المرحلة العمرية",
    "الحالة",
    "ملاحظات"
  ];
  const lines = [
    headers,
    ...rows.map((item) => [
      item.church || "",
      item.phone || "",
      item.date || "",
      item.time || "",
      item.bookedBy || "",
      Array.isArray(item.ages) ? item.ages.join("، ") : "",
      normalizeStatus(item),
      item.notes || ""
    ])
  ];
  const csvContent = "\ufeff" + lines
    .map((line) => line.map((val) => `"${String(val).replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const suffix = monthFilter.value ? `-${monthFilter.value}` : "";
  link.href = url;
  link.download = `bookings${suffix}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

lockButton.addEventListener("click", async () => {
  try {
    await firebaseModules.signOut(auth);
  } catch (error) {
    showConnectionStatus(`تعذر تسجيل الخروج: ${error.message}`, true);
  }
});

selectPrimaryBtn.addEventListener("click", () => {
  const current = new Set(Array.from(form.querySelectorAll('input[name="ages"]:checked')).map((el) => el.value));
  for (const age of PRIMARY_AGES) current.add(age);
  setAgesSelection(Array.from(current));
});

selectSeminarsBtn.addEventListener("click", () => {
  const current = new Set(Array.from(form.querySelectorAll('input[name="ages"]:checked')).map((el) => el.value));
  for (const age of SEMINAR_AGES) current.add(age);
  setAgesSelection(Array.from(current));
});

clearAgesBtn.addEventListener("click", () => setAgesSelection([]));

confirmConflictSaveBtn.addEventListener("click", async () => {
  if (!pendingConflictBooking) return;
  const bookingToSave = pendingConflictBooking;
  const wasEditing = pendingConflictWasEditing;
  hideConflictAlert();
  await commitBooking(bookingToSave, wasEditing);
});

dismissConflictBtn.addEventListener("click", () => {
  hideConflictAlert();
  form.elements.date.focus();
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

  const selectedStatus = STATUS_OPTIONS.includes(data.get("status"))
    ? data.get("status")
    : "قيد التنفيذ";

  const booking = {
    id: editingId || firebaseModules.doc(firebaseModules.collection(db, "bookings")).id,
    church: String(data.get("church") || "").trim(),
    phone: String(data.get("phone") || "").trim(),
    date: String(data.get("date") || ""),
    time: String(data.get("time") || ""),
    bookedBy: String(data.get("bookedBy") || "").trim(),
    status: selectedStatus,
    notes: String(data.get("notes") || "").trim(),
    ages,
    completed: selectedStatus === "تم",
    createdAt: existingBooking?.createdAt || firebaseModules.serverTimestamp()
  };

  const wasEditing = editingId !== null;
  const conflicts = findConflictingBookings(booking);
  if (conflicts.length > 0) {
    showConflictAlert(conflicts, booking, wasEditing);
    return;
  }

  hideConflictAlert();
  await commitBooking(booking, wasEditing);
});

cancelEdit.addEventListener("click", resetForm);
search.addEventListener("input", renderBookings);
monthFilter.addEventListener("change", renderBookings);
sortOrder.addEventListener("change", renderBookings);
exportCsvBtn.addEventListener("click", exportFilteredCsv);
printTableBtn.addEventListener("click", () => window.print());

async function initializeFirebase() {
  try {
    const [appModule, authModule, firestoreModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js")
    ]);
    firebaseModules = { ...appModule, ...authModule, ...firestoreModule };
    const app = firebaseModules.initializeApp(firebaseConfig);
    auth = firebaseModules.getAuth(app);
    db = firebaseModules.getFirestore(app);
    firebaseModules.onAuthStateChanged(auth, handleAuthState);
  } catch (error) {
    authNotice.textContent = `تعذر تحميل خدمة تسجيل الدخول: ${error.message}`;
  }
}

initializeFirebase();
