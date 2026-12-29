import { firebaseConfig } from "./firebase-config.js";
import { initAdminRoles } from "./admin-roles.js";

const STORAGE_KEY = "church-service-bookings";
const MIGRATION_KEY = "church-service-bookings-firebase-migrated";
const PUBLIC_SYNC_KEY = "church-service-bookings-public-synced-v2";
const BOOKINGS_CACHE_KEY = "church-bookings-cache-v1";
const LEGACY_BOOKINGS_CACHE_KEY = "church-service-bookings-cache-v1";
const BOOKINGS_QUEUE_KEY = "church-service-bookings-queue-v1";
const OFFLINE_SESSION_KEY = "church-bookings-session-v1";
const OFFLINE_ROLE_KEY = "church-bookings-role-v1";
const LOGGED_OUT_FLAG_KEY = "church-bookings-logged-out-v1";
const ADMIN_EMAIL = "andrewmaher434@gmail.com";
const RLM = "\u200F";
const BOOKER_LABEL = "الخادم المسؤل";

const AGE_OPTIONS = [
  "كيجي",
  "حضانة",
  "1 ابتدائي",
  "2 ابتدائي",
  "3 ابتدائي",
  "4 ابتدائي",
  "ندوة 5 و6 ولاد",
  "ندوة 5 و6 بنات",
  "ندوة أهالي"
];

const PRIMARY_AGES = [
  "1 ابتدائي",
  "2 ابتدائي",
  "3 ابتدائي",
  "4 ابتدائي"
];

const SEMINAR_AGES = [
  "ندوة 5 و6 ولاد",
  "ندوة 5 و6 بنات",
  "ندوة أهالي"
];

const AGE_ALIASES = {
  "أولى ابتدائي": "1 ابتدائي",
  "اولى ابتدائي": "1 ابتدائي",
  "1 ابتدائي": "1 ابتدائي",
  "ابتدائي ١": "1 ابتدائي",
  "ثانية ابتدائي": "2 ابتدائي",
  "2 ابتدائي": "2 ابتدائي",
  "ابتدائي ٢": "2 ابتدائي",
  "ثالثة ابتدائي": "3 ابتدائي",
  "3 ابتدائي": "3 ابتدائي",
  "رابعة ابتدائي": "4 ابتدائي",
  "4 ابتدائي": "4 ابتدائي",
  "ندوات خامسة وسادسة أولاد": "ندوة 5 و6 ولاد",
  "ندوات 5 و6 أولاد": "ندوة 5 و6 ولاد",
  "ندوة 5 و6 أولاد": "ندوة 5 و6 ولاد",
  "ندوات 5 و6 ولاد": "ندوة 5 و6 ولاد",
  "خامسة وسادسة بنات": "ندوة 5 و6 بنات",
  "5 و6 بنات": "ندوة 5 و6 بنات",
  "ندوة 5 و6 بنات": "ندوة 5 و6 بنات"
};

const STATUS_OPTIONS = ["قيد التنفيذ", "مؤجل", "تم"];

const appContent = document.querySelector("#app-content");
const authStatus = document.querySelector("#auth-status");
const authNotice = document.querySelector("#auth-notice");
const lockButton = document.querySelector("#lock-button");
const tabActive = document.querySelector("#tab-active");
const tabCompleted = document.querySelector("#tab-completed");
const activeTabCount = document.querySelector("#active-tab-count");
const completedTabCount = document.querySelector("#completed-tab-count");
const activeView = document.querySelector("#active-view");
const completedView = document.querySelector("#completed-view");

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

const completedList = document.querySelector("#completed-list");
const completedSearch = document.querySelector("#completed-search");
const completedMonthFilter = document.querySelector("#completed-month-filter");
const completedCount = document.querySelector("#completed-count");
const completedEmptyState = document.querySelector("#completed-empty-state");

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

const adminPanel = document.querySelector("#admin-panel");
const adminSectionDetails = document.querySelector("#adminSectionDetails");
const adminNotice = document.querySelector("#admin-notice");

let auth;
let db;
let firebaseApp;
let isUnlocked = false;
let isOfflineSession = false;
let unsubscribeBookings = null;
let cleanupAdmin = null;
let adminDetailsTouched = false;
let bookings = [];
let editingId = null;
let isReady = false;
let syncingUid = null;
let firebaseModules;
let pendingConflictBooking = null;
let pendingConflictWasEditing = false;
let activeTab = "active";
let isStatusMenuOpen = false;
let pendingRenderTimer = null;
let isFlushingQueue = false;
let syncNowBtn = null;

adminSectionDetails?.addEventListener("toggle", () => {
  adminDetailsTouched = true;
});

function isPermissionError(error) {
  return (
    error?.code === "permission-denied" ||
    /insufficient permissions/i.test(error?.message || "")
  );
}

function isLoggedOutFlag() {
  try {
    return sessionStorage.getItem(LOGGED_OUT_FLAG_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function setLoggedOutFlag(enabled) {
  try {
    if (enabled) sessionStorage.setItem(LOGGED_OUT_FLAG_KEY, "1");
    else sessionStorage.removeItem(LOGGED_OUT_FLAG_KEY);
  } catch (_) {}
}

function canUseOnlineFirebase() {
  return Boolean(navigator.onLine && db && firebaseModules && !isOfflineSession);
}

function createBookingId() {
  if (db && firebaseModules) {
    return firebaseModules.doc(firebaseModules.collection(db, "bookings")).id;
  }
  return `bkg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function loadOfflineSession() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_SESSION_KEY) || "null");
  } catch (_) {
    return null;
  }
}

function saveOfflineSession(user) {
  try {
    localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify({
      email: String(user?.email || "").trim().toLowerCase(),
      uid: String(user?.uid || ""),
      isAnonymous: Boolean(user?.isAnonymous),
      savedAt: Date.now()
    }));
  } catch (_) {}
}

function loadOfflineRole(email, uid) {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFLINE_ROLE_KEY) || "null");
    if (!raw) return null;
    const normEmail = String(email || "").trim().toLowerCase();
    const match = (normEmail && raw.email === normEmail) || (uid && raw.uid === uid);
    return match ? raw : null;
  } catch (_) {
    return null;
  }
}

function saveOfflineRole(user, role) {
  try {
    localStorage.setItem(OFFLINE_ROLE_KEY, JSON.stringify({
      email: String(user?.email || "").trim().toLowerCase(),
      uid: String(user?.uid || ""),
      role: role || "viewer",
      savedAt: Date.now()
    }));
  } catch (_) {}
}

function clearOfflineAuthKeys() {
  try {
    localStorage.removeItem(OFFLINE_SESSION_KEY);
    localStorage.removeItem(OFFLINE_ROLE_KEY);
  } catch (_) {}
}

function showAdminNotice(message, isError = false) {
  if (!adminNotice) return;
  adminNotice.textContent = message;
  adminNotice.classList.toggle("error", isError);
}

function isBookerText(text) {
  const cleaned = String(text || "").trim();
  return cleaned === "الحاجز" || cleaned === "اسم اللي حجز" || cleaned === "اسم الحاجز";
}

function renameBookerLabels() {
  if (form) {
    form.querySelectorAll("label").forEach((lbl) => {
      if (isBookerText(lbl.textContent)) {
        lbl.textContent = BOOKER_LABEL;
      }
    });
  }

  document.querySelectorAll("table th").forEach((th) => {
    if (isBookerText(th.textContent)) {
      th.textContent = BOOKER_LABEL;
    }
  });

  document.querySelectorAll("table td[data-label]").forEach((td) => {
    if (isBookerText(td.dataset.label)) {
      td.dataset.label = BOOKER_LABEL;
    }
  });
}

function cleanNotesPlaceholder() {
  if (!form) return;
  const notesField = form.elements.notes || form.querySelector('[name="notes"], #notes');
  if (!notesField || typeof notesField.placeholder !== "string") return;

  notesField.placeholder = notesField.placeholder
    .replace(/العنوان\s*[،,]\s*/g, "")
    .replace(/\s*[،,]\s*العنوان/g, "")
    .trim();
}

function applyWideLayoutStyles() {
  if (document.getElementById("wide-table-layout-style")) return;

  const style = document.createElement("style");
  style.id = "wide-table-layout-style";
  style.textContent = `
    .container,
    main,
    #app-content,
    .card,
    .table-wrap,
    .table-responsive {
      max-width: 98vw !important;
      width: 100% !important;
    }

    table {
      width: 100% !important;
      table-layout: auto !important;
      font-size: 13.5px;
    }

    th,
    td {
      padding: 8px 8px !important;
      vertical-align: middle !important;
      word-break: break-word;
    }

    th {
      white-space: nowrap;
    }

    td {
      white-space: normal;
    }

    .offline-sync-btn {
      margin-inline-start: 8px;
      padding: 4px 10px;
      font-size: 12px;
      border-radius: 8px;
      border: 1px solid #cbd9d1;
      background: #edf4ef;
      color: #194b3a;
      cursor: pointer;
    }

    .offline-sync-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  `;
  document.head.append(style);
}

function stripDirectionMarks(value) {
  return String(value || "").replace(/[\u200e\u200f]/g, "").trim();
}

function normalizeAgeValue(age) {
  if (typeof age !== "string") return "";
  const cleaned = stripDirectionMarks(age);
  const mapped = AGE_ALIASES[cleaned] || cleaned;
  return AGE_OPTIONS.includes(mapped) ? mapped : "";
}

function normalizeAgesList(ages) {
  if (!Array.isArray(ages)) return [];
  const unique = [];
  for (const age of ages) {
    const normalized = normalizeAgeValue(age);
    if (normalized && !unique.includes(normalized)) {
      unique.push(normalized);
    }
  }
  return unique;
}

function formatAgeDisplay(age) {
  const normalized = normalizeAgeValue(age);
  if (!normalized) return String(age || "");
  if (/[0-9٠-٩]/.test(normalized)) {
    return `${RLM}${normalized}`;
  }
  return normalized;
}

function formatTime12Hour(timeStr) {
  if (!timeStr || typeof timeStr !== "string") return "—";
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return timeStr;
  const hours = Number(match[1]);
  const minutes = match[2];
  if (Number.isNaN(hours) || hours < 0 || hours > 23) return timeStr;
  const period = hours >= 12 ? "م" : "ص";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${RLM}${hour12}:${minutes} ${period}`;
}

function ensureSyncButton() {
  if (!connectionStatus || syncNowBtn) return;
  syncNowBtn = document.createElement("button");
  syncNowBtn.type = "button";
  syncNowBtn.className = "offline-sync-btn no-print";
  syncNowBtn.textContent = "مزامنة الآن";
  syncNowBtn.addEventListener("click", () => {
    flushOfflineQueue().catch(() => {});
  });
  connectionStatus.insertAdjacentElement("afterend", syncNowBtn);
  updateSyncButtonState();
}

function readQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem(BOOKINGS_QUEUE_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function writeQueue(queue) {
  try {
    localStorage.setItem(BOOKINGS_QUEUE_KEY, JSON.stringify(queue));
  } catch (_) {}
  updateSyncButtonState();
}

function readCachedBookingsArray() {
  try {
    for (const keyName of [BOOKINGS_CACHE_KEY, LEGACY_BOOKINGS_CACHE_KEY]) {
      const raw = JSON.parse(localStorage.getItem(keyName) || "null");
      if (Array.isArray(raw?.bookings) && raw.bookings.length) {
        return raw.bookings;
      }
      if (Array.isArray(raw) && raw.length) {
        return raw;
      }
    }
    return [];
  } catch (_) {
    return [];
  }
}

function saveBookingsCache() {
  try {
    const cachedExisting = readCachedBookingsArray();
    if (bookings.length === 0 && cachedExisting.length > 0 && !navigator.onLine) {
      return;
    }
    const payload = JSON.stringify({
      bookings,
      savedAt: Date.now()
    });
    localStorage.setItem(BOOKINGS_CACHE_KEY, payload);
    localStorage.setItem(LEGACY_BOOKINGS_CACHE_KEY, payload);
  } catch (_) {}
}

function loadBookingsCache() {
  try {
    const listFromCache = readCachedBookingsArray();
    if (!listFromCache.length) return false;
    bookings = listFromCache.map((item) => ({
      ...item,
      area: typeof item.area === "string" ? item.area : "",
      status: STATUS_OPTIONS.includes(item.status)
        ? item.status
        : item.completed === true ? "تم" : "قيد التنفيذ",
      notes: typeof item.notes === "string" ? item.notes : "",
      ages: normalizeAgesList(item.ages)
    }));
    return true;
  } catch (_) {
    return false;
  }
}

function updateSyncButtonState() {
  ensureSyncButton();
  if (!syncNowBtn) return;
  const pending = readQueue().length;
  syncNowBtn.textContent = pending > 0 ? `مزامنة الآن (${pending})` : "مزامنة الآن";
  syncNowBtn.disabled = !canUseOnlineFirebase() || pending === 0 || isFlushingQueue;
}

function enqueueBookingOp(op) {
  const queue = readQueue();
  const entry = {
    opId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    updatedAt: Date.now(),
    ...op
  };
  let filtered = queue;
  if (entry.type === "delete") {
    filtered = queue.filter((q) => q.id !== entry.id);
    filtered.push(entry);
  } else if (entry.type === "upsert") {
    filtered = queue.filter((q) => !(q.id === entry.id && q.type === "upsert"));
    filtered.push(entry);
  } else if (entry.type === "status") {
    const hasUpsert = queue.some((q) => q.id === entry.id && q.type === "upsert");
    if (hasUpsert) {
      filtered = queue.map((q) => {
        if (q.id === entry.id && q.type === "upsert") {
          return {
            ...q,
            updatedAt: entry.updatedAt,
            booking: {
              ...q.booking,
              status: entry.status,
              completed: entry.completed
            }
          };
        }
        return q;
      });
    } else {
      filtered = queue.filter((q) => !(q.id === entry.id && q.type === "status"));
      filtered.push(entry);
    }
  }
  writeQueue(filtered);
  saveBookingsCache();
  if (canUseOnlineFirebase()) {
    flushOfflineQueue().catch(() => {});
  }
}

function applyPendingQueueToBookings(remoteItems) {
  const queue = readQueue();
  const byId = new Map(remoteItems.map((b) => [b.id, { ...b }]));

  if ((!navigator.onLine || isOfflineSession) && byId.size === 0) {
    for (const cached of readCachedBookingsArray()) {
      if (cached?.id) byId.set(cached.id, { ...cached });
    }
  }

  for (const op of queue) {
    if (op.type === "delete") {
      byId.delete(op.id);
    } else if (op.type === "upsert" && op.booking) {
      const existing = byId.get(op.id);
      const existingTs = Number(existing?.updatedAt || 0);
      if (!existing || (op.updatedAt || 0) >= existingTs) {
        byId.set(op.id, { ...op.booking, updatedAt: op.updatedAt });
      }
    } else if (op.type === "status") {
      const existing = byId.get(op.id);
      if (existing) {
        byId.set(op.id, {
          ...existing,
          status: op.status,
          completed: op.completed,
          updatedAt: op.updatedAt
        });
      }
    }
  }
  return Array.from(byId.values());
}

async function applyOpToFirestore(op) {
  if (!canUseOnlineFirebase()) throw new Error("Firebase غير جاهز.");
  if (op.type === "delete") {
    const batch = firebaseModules.writeBatch(db);
    batch.delete(firebaseModules.doc(db, "bookings", op.id));
    batch.delete(firebaseModules.doc(db, "publicBookings", op.id));
    await batch.commit();
    return;
  }
  if (op.type === "upsert" && op.booking) {
    const b = op.booking;
    const statusValue = normalizeStatus(b);
    const stored = {
      ...toStoredBooking(b),
      updatedAt: op.updatedAt || Date.now(),
      createdAt: typeof b.createdAt === "number"
        ? firebaseModules.serverTimestamp()
        : (b.createdAt || firebaseModules.serverTimestamp())
    };
    const batch = firebaseModules.writeBatch(db);
    batch.set(firebaseModules.doc(db, "bookings", b.id), stored, { merge: true });
    batch.set(firebaseModules.doc(db, "publicBookings", b.id), toPublicBooking({ ...b, status: statusValue }), { merge: true });
    await batch.commit();
    return;
  }
  if (op.type === "status") {
    const completed = op.status === "تم";
    await firebaseModules.setDoc(
      firebaseModules.doc(db, "bookings", op.id),
      { status: op.status, completed, updatedAt: op.updatedAt || Date.now() },
      { merge: true }
    );
    const current = bookings.find((x) => x.id === op.id);
    if (current) {
      await firebaseModules.setDoc(
        firebaseModules.doc(db, "publicBookings", op.id),
        toPublicBooking({ ...current, status: op.status, completed }),
        { merge: true }
      );
    }
  }
}

async function flushOfflineQueue() {
  if (isFlushingQueue || !canUseOnlineFirebase()) return;
  const queue = readQueue();
  if (!queue.length) {
    updateSyncButtonState();
    return;
  }
  isFlushingQueue = true;
  updateSyncButtonState();
  showConnectionStatus(`جارٍ مزامنة ${queue.length} تعديل محفوظ أوفلاين...`);
  try {
    const remaining = [];
    let blockedByPermissions = 0;
    for (let i = 0; i < queue.length; i++) {
      const op = queue[i];
      try {
        await applyOpToFirestore(op);
      } catch (error) {
        if (isPermissionError(error)) {
          blockedByPermissions += 1;
        } else {
          remaining.push(op, ...queue.slice(i + 1));
          break;
        }
      }
    }
    writeQueue(remaining);
    if (!remaining.length && blockedByPermissions === 0) {
      saveBookingsCache();
      showConnectionStatus("متصل بقاعدة البيانات؛ تمت مزامنة جميع التعديلات بنجاح.");
    } else if (blockedByPermissions > 0 && !remaining.length) {
      showConnectionStatus(
        `تمت إزالة ${blockedByPermissions} تعديل مرفوض بسبب نقص الصلاحيات في Firestore.`,
        true
      );
    } else {
      showConnectionStatus(`متصل؛ تبقّى ${remaining.length} تعديل لم يُزامن.`, true);
    }
  } finally {
    isFlushingQueue = false;
    updateSyncButtonState();
  }
}

function openOfflineFallbackApp() {
  if (isLoggedOutFlag()) return false;
  const sess = loadOfflineSession();
  const cachedBookings = readCachedBookingsArray();
  const hasQueue = readQueue().length > 0;
  if (!sess && !cachedBookings.length && !hasQueue) return false;

  isUnlocked = true;
  isOfflineSession = true;
  isReady = true;
  if (authStatus) authStatus.hidden = true;
  if (appContent) appContent.hidden = false;
  if (adminPanel) adminPanel.hidden = true;

  applyWideLayoutStyles();
  ensureSyncButton();
  cleanNotesPlaceholder();
  renameBookerLabels();
  ensureAreaInput();
  ensureAreaColumnHeader();
  switchTab("active");

  loadBookingsCache();
  bookings = applyPendingQueueToBookings(bookings);
  renderBookings();
  showConnectionStatus("وضع أوفلاين؛ عرض النسخة المحفوظة محليًا.", true);
  return true;
}

function findAgesContainerBox() {
  if (!form) return null;
  const firstAgeInput = form.querySelector('input[name="ages"]');
  if (!firstAgeInput) return null;

  let curr = firstAgeInput.parentElement;
  while (curr && curr !== form) {
    if (curr.parentElement === form) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return firstAgeInput.parentElement;
}

function ensureAreaInput() {
  if (!form) return;

  let wrapper = form.querySelector(".area-field");
  if (!wrapper) {
    wrapper = document.createElement("div");
    wrapper.className = "field area-field";
    wrapper.style.marginTop = "10px";
    wrapper.style.marginBottom = "10px";

    const label = document.createElement("label");
    label.setAttribute("for", "area");
    label.textContent = "المنطقة أو العنوان";

    const input = document.createElement("input");
    input.type = "text";
    input.id = "area";
    input.name = "area";
    input.placeholder = "مثال: شبرا، الهرم، شارع كذا...";

    wrapper.append(label, input);
  }

  const agesBox = findAgesContainerBox();
  if (agesBox && agesBox.parentElement === form) {
    if (wrapper.nextSibling !== agesBox) {
      form.insertBefore(wrapper, agesBox);
    }
  } else if (!wrapper.parentElement) {
    form.append(wrapper);
  }
}

function ensureAreaColumnHeader() {
  applyWideLayoutStyles();
  renameBookerLabels();
  const tables = [
    list?.closest("table"),
    completedList?.closest("table")
  ].filter(Boolean);

  for (const table of tables) {
    const headerRow = table.querySelector("thead tr");
    if (!headerRow) continue;
    if (headerRow.querySelector('th[data-col="area"]')) continue;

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
}

function syncStaticAgeCheckboxes() {
  if (!form) return;
  const inputs = Array.from(form.querySelectorAll('input[name="ages"]'));
  if (inputs.length === 0) return;

  const labels = [];
  inputs.forEach((input, idx) => {
    const targetAge = AGE_OPTIONS[idx] || normalizeAgeValue(input.value);
    if (targetAge) {
      input.value = targetAge;
    }
    const parentLabel = input.closest("label");
    if (parentLabel && targetAge) {
      const displayText = formatAgeDisplay(targetAge);
      const textTarget = parentLabel.querySelector("span") || parentLabel;
      if (textTarget === parentLabel) {
        parentLabel.replaceChildren(input, document.createTextNode(` ${displayText}`));
      } else {
        textTarget.textContent = displayText;
      }
      labels.push(parentLabel);
    }
  });

  if (labels.length > 0) {
    const container = labels[0].parentElement;
    if (container) {
      const splitIndex = Math.ceil(labels.length / 2);
      const row1 = document.createElement("div");
      const row2 = document.createElement("div");
      for (const row of [row1, row2]) {
        row.style.display = "flex";
        row.style.flexWrap = "wrap";
        row.style.gap = "8px";
        row.style.width = "100%";
        row.style.alignItems = "center";
      }
      container.style.display = "flex";
      container.style.flexDirection = "column";
      container.style.gap = "8px";

      labels.forEach((lbl, index) => {
        if (index < splitIndex) {
          row1.append(lbl);
        } else {
          row2.append(lbl);
        }
      });
      container.replaceChildren(row1, row2);
    }
  }
}

function selectAllSeminars() {
  if (!form) return;
  const seminarCleaned = new Set(SEMINAR_AGES.map((a) => stripDirectionMarks(a)));
  form.querySelectorAll('input[name="ages"]').forEach((input) => {
    const cleanedVal = stripDirectionMarks(input.value);
    const labelText = stripDirectionMarks(input.closest("label")?.textContent || "");
    if (
      seminarCleaned.has(cleanedVal) ||
      seminarCleaned.has(labelText) ||
      cleanedVal.includes("ندوة") ||
      labelText.includes("ندوة")
    ) {
      input.checked = true;
    }
  });
}

function selectAllPrimary() {
  if (!form) return;
  const primaryCleaned = new Set(PRIMARY_AGES.map((a) => stripDirectionMarks(a)));
  form.querySelectorAll('input[name="ages"]').forEach((input) => {
    const cleanedVal = stripDirectionMarks(input.value);
    const labelText = stripDirectionMarks(input.closest("label")?.textContent || "");
    if (
      primaryCleaned.has(cleanedVal) ||
      primaryCleaned.has(labelText) ||
      cleanedVal.includes("ابتدائي") ||
      labelText.includes("ابتدائي")
    ) {
      input.checked = true;
    }
  });
}

function clearPendingRenderTimer() {
  if (pendingRenderTimer) {
    clearTimeout(pendingRenderTimer);
    pendingRenderTimer = null;
  }
}

function switchTab(nextTab) {
  isStatusMenuOpen = false;
  clearPendingRenderTimer();
  activeTab = nextTab === "completed" ? "completed" : "active";
  const isCompletedTab = activeTab === "completed";
  if (activeView) activeView.hidden = isCompletedTab;
  if (completedView) completedView.hidden = !isCompletedTab;
  tabActive?.setAttribute("aria-selected", String(!isCompletedTab));
  tabCompleted?.setAttribute("aria-selected", String(isCompletedTab));
  tabActive?.classList.toggle("primary", !isCompletedTab);
  tabActive?.classList.toggle("secondary", isCompletedTab);
  tabCompleted?.classList.toggle("primary", isCompletedTab);
  tabCompleted?.classList.toggle("secondary", !isCompletedTab);
  renderBookings();
}

function resetState() {
  isUnlocked = false;
  isOfflineSession = false;
  unsubscribeBookings?.();
  unsubscribeBookings = null;
  cleanupAdmin?.();
  cleanupAdmin = null;
  if (adminPanel) adminPanel.hidden = true;
  clearPendingRenderTimer();
  syncingUid = null;
  isReady = false;
  isStatusMenuOpen = false;
  activeTab = "active";
  bookings = [];
  list?.replaceChildren();
  completedList?.replaceChildren();
  if (count) count.textContent = "";
  if (completedCount) completedCount.textContent = "";
  resetForm();
  if (search) search.value = "";
  if (completedSearch) completedSearch.value = "";
  updateSyncButtonState();
}

function returnToLogin() {
  if (!navigator.onLine && !isLoggedOutFlag() && openOfflineFallbackApp()) {
    return;
  }
  resetState();
  if (appContent) appContent.hidden = true;
  if (authStatus) authStatus.hidden = false;
  if (authNotice) authNotice.textContent = "جارٍ التحويل إلى صفحة تسجيل الدخول...";
  window.location.replace("index.html");
}

phoneInput?.addEventListener("input", () => {
  const digitsOnly = phoneInput.value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[^0-9]/g, "");
  if (phoneInput.value !== digitsOnly) phoneInput.value = digitsOnly;
});

function showNotice(message, isError = false) {
  if (!notice) return;
  notice.textContent = message;
  notice.classList.toggle("error", isError);
}

function showConnectionStatus(message, isError = false) {
  if (!connectionStatus) return;
  const pending = readQueue().length;
  const suffix = pending > 0 ? ` • ${pending} معلّق` : "";
  connectionStatus.textContent = `${message}${suffix}`;
  connectionStatus.classList.toggle("error", isError);
  updateSyncButtonState();
}

function createCell(value, label = "") {
  const cell = document.createElement("td");
  if (label) {
    cell.dataset.label = isBookerText(label) ? BOOKER_LABEL : label;
  }
  cell.textContent = value || "—";
  return cell;
}

function createAgesCell(agesList) {
  const cell = document.createElement("td");
  cell.dataset.label = "المرحلة العمرية";
  cell.style.minWidth = "160px";
  cell.style.whiteSpace = "normal";

  if (!Array.isArray(agesList) || agesList.length === 0) {
    cell.textContent = "—";
    return cell;
  }

  const stack = document.createElement("div");
  stack.style.display = "flex";
  stack.style.flexDirection = "column";
  stack.style.gap = "3px";
  stack.style.alignItems = "flex-start";

  for (const age of agesList) {
    const item = document.createElement("div");
    item.textContent = formatAgeDisplay(age);
    item.style.lineHeight = "1.35";
    stack.append(item);
  }

  cell.append(stack);
  return cell;
}

function normalizeStatus(booking) {
  if (STATUS_OPTIONS.includes(booking.status)) return booking.status;
  return booking.completed === true ? "تم" : "قيد التنفيذ";
}

function normalizeDateKey(dateStr) {
  return String(dateStr || "")
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim();
}

function findConflictingBookings(candidate) {
  const candidateDate = normalizeDateKey(candidate.date);
  if (!candidateDate) return [];
  return bookings.filter((item) => {
    if (item.id === candidate.id) return false;
    const status = normalizeStatus(item);
    if (status === "مؤجل" || status === "تم") return false;
    return normalizeDateKey(item.date) === candidateDate;
  });
}

function hideConflictAlert() {
  if (conflictAlert) {
    conflictAlert.hidden = true;
    conflictAlert.style.display = "";
  }
  if (conflictMessage) conflictMessage.textContent = "";
  conflictList?.replaceChildren();
  pendingConflictBooking = null;
  pendingConflictWasEditing = false;
}

function showConflictAlert(conflicts, booking, wasEditing) {
  if (!conflictAlert || !conflictMessage || !conflictList) return;
  pendingConflictBooking = booking;
  pendingConflictWasEditing = wasEditing;
  const formattedDate = normalizeDateKey(booking.date);
  conflictMessage.textContent = `تنبيه: يوجد ${conflicts.length} حجز في نفس التاريخ (${formattedDate}). راجع المواعيد قبل الحفظ:`;
  conflictList.replaceChildren();
  for (const item of conflicts) {
    const li = document.createElement("li");
    li.textContent = `${item.church} — الساعة ${formatTime12Hour(item.time)} (${normalizeStatus(item)})`;
    conflictList.append(li);
  }
  conflictAlert.hidden = false;
  conflictAlert.style.display = "block";
  conflictAlert.scrollIntoView({ behavior: "smooth", block: "center" });
}

function setAgesSelection(values) {
  const normalizedValues = normalizeAgesList(values);
  const cleanedSet = new Set(normalizedValues.map((v) => stripDirectionMarks(v)));
  form?.querySelectorAll('input[name="ages"]').forEach((input) => {
    const cleanedInputValue = stripDirectionMarks(input.value);
    const normalizedInputValue = normalizeAgeValue(input.value);
    input.checked =
      normalizedValues.includes(input.value) ||
      (normalizedInputValue && normalizedValues.includes(normalizedInputValue)) ||
      (cleanedInputValue && cleanedSet.has(cleanedInputValue));
  });
}

function getSortedBookings(items) {
  const mode = sortOrder?.value || "date-asc";
  const copy = [...items];
  if (mode === "date-desc") {
    return copy.sort((a, b) =>
      (b.date || "").localeCompare(a.date || "") ||
      (b.time || "").localeCompare(a.time || "") ||
      (a.church || "").localeCompare(b.church || "", "ar")
    );
  }
  return copy.sort((a, b) =>
    (a.date || "").localeCompare(b.date || "") ||
    (a.time || "").localeCompare(b.time || "") ||
    (a.church || "").localeCompare(b.church || "", "ar")
  );
}

function getFilteredActiveBookings() {
  const queryText = (search?.value || "").trim().toLocaleLowerCase("ar");
  const selectedMonth = monthFilter?.value || "";
  const filtered = bookings.filter((booking) => {
    if (normalizeStatus(booking) === "تم") return false;
    const statusText = normalizeStatus(booking);
    const agesText = normalizeAgesList(booking.ages).map(formatAgeDisplay).join("، ");
    const matchesSearch = !queryText || [
      booking.church,
      booking.area || "",
      booking.phone,
      booking.bookedBy,
      booking.notes || "",
      statusText,
      agesText
    ].some((value) => String(value).toLocaleLowerCase("ar").includes(queryText));
    const matchesMonth = !selectedMonth || (booking.date && booking.date.slice(5, 7) === selectedMonth);
    return matchesSearch && matchesMonth;
  });
  return getSortedBookings(filtered);
}

function getFilteredCompletedBookings() {
  const queryText = (completedSearch?.value || "").trim().toLocaleLowerCase("ar");
  const selectedMonth = completedMonthFilter?.value || "";
  const filtered = bookings.filter((booking) => {
    if (normalizeStatus(booking) !== "تم") return false;
    const agesText = normalizeAgesList(booking.ages).map(formatAgeDisplay).join("، ");
    const matchesSearch = !queryText || [
      booking.church,
      booking.area || "",
      booking.phone,
      booking.bookedBy,
      booking.notes || "",
      agesText
    ].some((value) => String(value).toLocaleLowerCase("ar").includes(queryText));
    const matchesMonth = !selectedMonth || (booking.date && booking.date.slice(5, 7) === selectedMonth);
    return matchesSearch && matchesMonth;
  });
  return getSortedBookings(filtered);
}

function buildRow(booking) {
  ensureAreaColumnHeader();
  const statusValue = normalizeStatus(booking);
  const agesList = normalizeAgesList(booking.ages);
  const row = document.createElement("tr");
  if (statusValue === "تم") {
    row.classList.add("completed-row");
  } else if (statusValue === "مؤجل") {
    row.classList.add("postponed-row");
  }

  const churchCell = createCell("", "الكنيسة");
  const churchDetails = document.createElement("span");
  churchDetails.textContent = booking.church || "—";
  churchCell.append(churchDetails);

  if (statusValue === "تم" || statusValue === "مؤجل") {
    const badge = document.createElement("span");
    badge.className = `time-badge ${statusValue === "تم" ? "badge-done" : "badge-postponed"}`;
    badge.textContent = statusValue === "تم" ? "تمت" : "مؤجل";
    churchCell.append(badge);
  }

  const statusCell = createCell("", "الحالة");
  statusCell.textContent = "";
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
  statusSelect.addEventListener("pointerdown", () => {
    isStatusMenuOpen = true;
    clearPendingRenderTimer();
  });
  statusSelect.addEventListener("blur", () => {
    isStatusMenuOpen = false;
    clearPendingRenderTimer();
    renderBookings();
  });
  statusSelect.addEventListener("change", () => {
    isStatusMenuOpen = false;
    clearPendingRenderTimer();
    updateBookingStatus(booking, statusSelect.value, statusSelect);
  });
  statusCell.append(statusSelect);

  row.append(
    churchCell,
    createCell(booking.area, "المنطقة / العنوان"),
    createCell(booking.phone, "التليفون"),
    createCell(booking.date, "تاريخ الخدمة"),
    createCell(formatTime12Hour(booking.time), "المعاد"),
    createCell(booking.bookedBy, BOOKER_LABEL),
    createAgesCell(agesList),
    statusCell,
    createCell(booking.notes, "ملاحظات")
  );

  const actions = document.createElement("td");
  actions.dataset.label = "إجراءات";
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
  return row;
}

function renderBookings() {
  ensureAreaColumnHeader();
  if (!list || !completedList) return;

  const allActive = bookings.filter((b) => normalizeStatus(b) !== "تم");
  const allCompleted = bookings.filter((b) => normalizeStatus(b) === "تم");
  if (activeTabCount) activeTabCount.textContent = String(allActive.length);
  if (completedTabCount) completedTabCount.textContent = String(allCompleted.length);

  const selectedMonth = monthFilter?.value || "";
  const filteredActive = getFilteredActiveBookings();
  list.replaceChildren();
  if (count) {
    count.textContent = selectedMonth
      ? `${filteredActive.length} ${filteredActive.length === 1 ? "حجز" : "حجوزات"} في الشهر المحدد`
      : `${filteredActive.length} ${filteredActive.length === 1 ? "حجز" : "حجوزات"}`;
  }
  if (emptyState) {
    emptyState.hidden = filteredActive.length !== 0;
    emptyState.textContent = !isReady
      ? "جارٍ تحميل الحجوزات..."
      : filteredActive.length === 0 && selectedMonth
        ? "لا توجد حجوزات في هذا الشهر."
        : allActive.length === 0
        ? "لا توجد حجوزات حالية مسجلة."
        : "لا توجد نتائج مطابقة للبحث.";
  }

  for (const booking of filteredActive) {
    list.append(buildRow(booking));
  }

  const selectedCompletedMonth = completedMonthFilter?.value || "";
  const filteredCompleted = getFilteredCompletedBookings();
  completedList.replaceChildren();
  if (completedCount) {
    completedCount.textContent = selectedCompletedMonth
      ? `${filteredCompleted.length} ${filteredCompleted.length === 1 ? "خدمة" : "خدمات"} منفذة في الشهر المحدد`
      : `${filteredCompleted.length} ${filteredCompleted.length === 1 ? "خدمة" : "خدمات"} منفذة`;
  }
  if (completedEmptyState) {
    completedEmptyState.hidden = filteredCompleted.length !== 0;
    completedEmptyState.textContent = !isReady
      ? "جارٍ تحميل الخدمات المنفذة..."
      : filteredCompleted.length === 0 && selectedCompletedMonth
        ? "لا توجد خدمات منفذة في هذا الشهر."
        : allCompleted.length === 0
        ? "لا توجد خدمات منفذة حتى الآن."
        : "لا توجد نتائج مطابقة للبحث.";
  }

  for (const booking of filteredCompleted) {
    completedList.append(buildRow(booking));
  }
}

async function updateBookingStatus(booking, newStatus, selectEl) {
  const prevStatus = normalizeStatus(booking);
  if (!isReady || !STATUS_OPTIONS.includes(newStatus) || newStatus === prevStatus) {
    selectEl.value = prevStatus;
    return;
  }

  const completed = newStatus === "تم";
  booking.status = newStatus;
  booking.completed = completed;
  saveBookingsCache();
  renderBookings();

  if (!canUseOnlineFirebase()) {
    enqueueBookingOp({ type: "status", id: booking.id, status: newStatus, completed });
    showNotice(
      completed
        ? `تم نقل حجز ${booking.church} إلى «الخدمات المنفذة (تم)» أوفلاين وسيُزامن تلقائيًا.`
        : `تم تحديث حالة حجز ${booking.church} إلى «${newStatus}» أوفلاين وسيُزامن تلقائيًا.`
    );
    return;
  }

  try {
    await firebaseModules.setDoc(
      firebaseModules.doc(db, "bookings", booking.id),
      { status: newStatus, completed, updatedAt: Date.now() },
      { merge: true }
    );
  } catch (error) {
    if (isPermissionError(error)) {
      showNotice(
        "تم حفظ الحالة محليًا، لكن قاعدة البيانات رفضت التعديل (نقص صلاحيات للحساب الحالي).",
        true
      );
      return;
    }
    enqueueBookingOp({ type: "status", id: booking.id, status: newStatus, completed });
    showNotice(`تم حفظ الحالة محليًا وسيُعاد المحاولة: ${error.message}`, true);
    return;
  }

  try {
    await firebaseModules.setDoc(
      firebaseModules.doc(db, "publicBookings", booking.id),
      toPublicBooking(booking),
      { merge: true }
    );
  } catch (error) {
    showNotice(`نجح في bookings وفشل في publicBookings: ${error.message}`, true);
    return;
  }

  showNotice(
    completed
      ? `تم نقل حجز ${booking.church} إلى «الخدمات المنفذة (تم)».`
      : `تم تحديث حالة حجز ${booking.church} إلى «${newStatus}».`
  );
}

function resetForm() {
  form?.reset();
  if (form?.elements.area) form.elements.area.value = "";
  cleanNotesPlaceholder();
  renameBookerLabels();
  editingId = null;
  if (formTitle) formTitle.textContent = "إضافة حجز جديد";
  const submitBtn = form?.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.textContent = "حفظ الحجز";
  if (cancelEdit) cancelEdit.hidden = true;
  hideConflictAlert();
  showNotice("");
}

function startEditing(booking) {
  if (!isReady || !form) return;
  ensureAreaInput();
  cleanNotesPlaceholder();
  renameBookerLabels();
  if (activeTab !== "active") switchTab("active");
  editingId = booking.id;
  if (form.elements.church) form.elements.church.value = booking.church || "";
  if (form.elements.area) form.elements.area.value = booking.area || "";
  if (form.elements.phone) form.elements.phone.value = booking.phone || "";
  if (form.elements.date) form.elements.date.value = booking.date || "";
  if (form.elements.time) form.elements.time.value = booking.time || "";
  if (form.elements.bookedBy) form.elements.bookedBy.value = booking.bookedBy || "";
  if (form.elements.notes) form.elements.notes.value = booking.notes || "";
  setAgesSelection(booking.ages);
  hideConflictAlert();
  if (formTitle) formTitle.textContent = "تعديل الحجز";
  const submitBtn = form.querySelector('button[type="submit"]');
  if (submitBtn) submitBtn.textContent = "حفظ التعديلات";
  if (cancelEdit) cancelEdit.hidden = false;
  showNotice("");
  form.elements.church?.focus();
}

function deleteBooking(id) {
  const booking = bookings.find((item) => item.id === id);
  if (!isReady || !booking || !window.confirm(`هل تريد حذف حجز ${booking.church}؟`)) return;

  const previousBookings = bookings;
  bookings = bookings.filter((item) => item.id !== id);
  if (editingId === id) resetForm();
  saveBookingsCache();
  renderBookings();

  if (!canUseOnlineFirebase()) {
    enqueueBookingOp({ type: "delete", id });
    showNotice(`تم حذف حجز ${booking.church} أوفلاين وسيُزامن تلقائيًا.`);
    return;
  }

  const batch = firebaseModules.writeBatch(db);
  batch.delete(firebaseModules.doc(db, "bookings", id));
  batch.delete(firebaseModules.doc(db, "publicBookings", id));
  batch.commit().catch((error) => {
    bookings = previousBookings;
    renderBookings();
    if (isPermissionError(error)) {
      showNotice(
        "تعذر حذف الحجز لأن قاعدة البيانات رفضت العملية (نقص صلاحيات للحساب الحالي).",
        true
      );
      return;
    }
    enqueueBookingOp({ type: "delete", id });
    showNotice(`تعذر حذف الحجز مباشرة؛ أُضيف لطابور المزامنة: ${error.message}`, true);
  });
}

function toPublicBooking(booking) {
  const statusValue = normalizeStatus(booking);
  return {
    id: booking.id,
    church: booking.church,
    area: String(booking.area || "").trim(),
    date: booking.date,
    time: booking.time,
    notes: String(booking.notes || "").trim(),
    ages: normalizeAgesList(booking.ages),
    completed: statusValue === "تم"
  };
}

function toStoredBooking(booking) {
  const statusValue = normalizeStatus(booking);
  return {
    id: booking.id,
    church: booking.church,
    area: String(booking.area || "").trim(),
    phone: booking.phone,
    date: booking.date,
    time: booking.time,
    bookedBy: booking.bookedBy,
    status: statusValue,
    notes: String(booking.notes || "").trim(),
    ages: normalizeAgesList(booking.ages),
    completed: statusValue === "تم",
    createdAt: booking.createdAt || (firebaseModules ? firebaseModules.serverTimestamp() : Date.now())
  };
}

function normalizeLegacyBooking(booking) {
  if (!booking || typeof booking !== "object" || Array.isArray(booking)) {
    throw new Error("يوجد حجز محلي بصيغة غير صحيحة.");
  }
  const id = typeof booking.id === "string" && booking.id
    ? booking.id
    : createBookingId();
  if (id.length > 128 || id.includes("/")) {
    throw new Error("يوجد حجز محلي بمعرّف غير صالح.");
  }
  const normalizedAges = normalizeAgesList(booking.ages);
  const normalized = {
    id,
    church: booking.church,
    area: typeof booking.area === "string" ? booking.area : "",
    phone: booking.phone,
    date: booking.date,
    time: booking.time,
    bookedBy: booking.bookedBy,
    status: "قيد التنفيذ",
    notes: "",
    completed: false,
    ages: normalizedAges
  };
  if (
    ![normalized.church, normalized.phone, normalized.date, normalized.time, normalized.bookedBy]
      .every((value) => typeof value === "string") ||
    normalized.ages.length === 0
  ) {
    throw new Error("يوجد حجز محلي لا يطابق البيانات المطلوبة، ولم يتم نقله.");
  }
  return normalized;
}

async function migrateLocalBookings() {
  if (!canUseOnlineFirebase()) return;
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
        ...toStoredBooking(booking),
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
  if (!canUseOnlineFirebase() || !user) return;
  const token = await user.getIdTokenResult();
  if (token.claims.role !== "admin") return;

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
  if (!isUnlocked || !canUseOnlineFirebase()) return;
  const bookingsQuery = firebaseModules.query(
    firebaseModules.collection(db, "bookings"),
    firebaseModules.orderBy("createdAt", "desc")
  );
  unsubscribeBookings?.();
  unsubscribeBookings = firebaseModules.onSnapshot(bookingsQuery, (snapshot) => {
    if (!isUnlocked) return;
    const prevById = new Map(bookings.map((b) => [b.id, b]));
    const remoteList = snapshot.docs.map((bookingDoc) => {
      const raw = bookingDoc.data();
      const prev = prevById.get(bookingDoc.id);
      const status = STATUS_OPTIONS.includes(raw.status)
        ? raw.status
        : prev?.status || (raw.completed === true ? "تم" : "قيد التنفيذ");
      const notes = typeof raw.notes === "string" ? raw.notes : (prev?.notes || "");
      const area = typeof raw.area === "string" ? raw.area : (prev?.area || "");
      return {
        ...raw,
        id: bookingDoc.id,
        area,
        status,
        notes,
        ages: normalizeAgesList(raw.ages || prev?.ages)
      };
    });

    const cachedList = readCachedBookingsArray();
    if (!navigator.onLine && remoteList.length === 0 && cachedList.length > 0) {
      bookings = applyPendingQueueToBookings(cachedList);
    } else {
      bookings = applyPendingQueueToBookings(remoteList);
      saveBookingsCache();
    }

    isReady = true;
    const fromCache = snapshot.metadata?.fromCache === true;

    if (!navigator.onLine) {
      showConnectionStatus("وضع أوفلاين؛ عرض النسخة المحفوظة محليًا.", true);
    } else if (fromCache) {
      showConnectionStatus("متصل؛ يتم عرض نسخة مؤقتة وجارٍ التحديث من قاعدة البيانات...", false);
    } else {
      showConnectionStatus("متصل بقاعدة البيانات؛ الحجوزات مشتركة بين زوار التطبيق.", false);
    }

    if (isStatusMenuOpen) {
      clearPendingRenderTimer();
      pendingRenderTimer = setTimeout(() => {
        pendingRenderTimer = null;
        if (!isStatusMenuOpen) renderBookings();
      }, 200);
    } else {
      renderBookings();
    }
  }, (error) => {
    if (!isUnlocked) return;
    const loadedCache = loadBookingsCache();
    isReady = loadedCache || bookings.length > 0;
    if (!navigator.onLine) {
      showConnectionStatus(
        loadedCache
          ? "وضع أوفلاين؛ يتم عرض الحجوزات المحفوظة محليًا."
          : "وضع أوفلاين؛ لا توجد نسخة محفوظة محليًا.",
        true
      );
    } else {
      showConnectionStatus(
        loadedCache
          ? `تعذر التحديث المباشر (${error.message})؛ يتم عرض نسخة مؤقتة.`
          : `تعذر تحميل الحجوزات: ${error.message}`,
        true
      );
    }
    renderBookings();
  });
}

async function handleAuthState(user) {
  if (isLoggedOutFlag()) {
    returnToLogin();
    return;
  }
  if (!user) {
    returnToLogin();
    return;
  }
  if (!user.email) {
    try {
      await firebaseModules.signOut(auth);
    } catch (error) {
      if (authNotice) authNotice.textContent = `تعذر إنهاء جلسة الدخول القديمة: ${error.message}`;
    }
    returnToLogin();
    return;
  }

  isUnlocked = true;
  isOfflineSession = false;
  saveOfflineSession(user);
  if (authStatus) authStatus.hidden = true;
  if (appContent) appContent.hidden = false;

  cleanupAdmin?.();
  cleanupAdmin = null;
  const email = (user.email || "").trim().toLowerCase();
  let emailRole = loadOfflineRole(email, user.uid)?.role || null;
  if (email && navigator.onLine) {
    try {
      const rSnap = await firebaseModules.getDoc(
        firebaseModules.doc(db, "email_roles", email)
      );
      if (rSnap.exists()) {
        emailRole = rSnap.data()?.role || emailRole;
      }
    } catch (_) {}
  }
  const isAdmin = !user.isAnonymous && (email === ADMIN_EMAIL || emailRole === "admin");
  saveOfflineRole(user, isAdmin ? "admin" : (emailRole || "editor"));
  if (adminPanel) adminPanel.hidden = !isAdmin;
  if (isAdmin && navigator.onLine) {
    if (adminSectionDetails && !adminDetailsTouched) {
      adminSectionDetails.open = true;
    }
    cleanupAdmin = initAdminRoles(firebaseApp, user, showAdminNotice);
  }

  applyWideLayoutStyles();
  ensureSyncButton();
  cleanNotesPlaceholder();
  renameBookerLabels();
  ensureAreaInput();
  ensureAreaColumnHeader();
  switchTab("active");

  if (loadBookingsCache()) {
    isReady = true;
    renderBookings();
  }

  if (syncingUid === user.uid && unsubscribeBookings) return;
  syncingUid = user.uid;
  showConnectionStatus(
    navigator.onLine ? "جارٍ تجهيز الحجوزات المشتركة..." : "وضع أوفلاين؛ الحجوزات محفوظة محليًا.",
    !navigator.onLine
  );
  if (navigator.onLine) {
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
    await flushOfflineQueue().catch(() => {});
  }
  if (!isUnlocked) return;
  watchBookings();
}

async function commitBooking(booking, wasEditing) {
  const localBooking = {
    ...booking,
    createdAt: typeof booking.createdAt === "number" ? booking.createdAt : Date.now(),
    updatedAt: Date.now()
  };

  const existingIdx = bookings.findIndex((b) => b.id === localBooking.id);
  if (existingIdx >= 0) {
    bookings[existingIdx] = localBooking;
  } else {
    bookings = [localBooking, ...bookings];
  }
  saveBookingsCache();

  const movedToCompleted = normalizeStatus(localBooking) === "تم";
  resetForm();
  if (movedToCompleted) {
    switchTab("completed");
  } else {
    renderBookings();
  }

  if (!canUseOnlineFirebase()) {
    enqueueBookingOp({ type: "upsert", id: localBooking.id, booking: localBooking });
    showNotice(
      movedToCompleted
        ? "تم حفظ الحجز أوفلاين ونقله إلى «الخدمات المنفذة (تم)» وسيُزامن تلقائيًا."
        : wasEditing
          ? "تم تحديث الحجز أوفلاين وسيُزامن تلقائيًا."
          : "تم حفظ الحجز أوفلاين وسيُزامن تلقائيًا."
    );
    return;
  }

  try {
    const batch = firebaseModules.writeBatch(db);
    batch.set(
      firebaseModules.doc(db, "bookings", localBooking.id),
      toStoredBooking(booking)
    );
    batch.set(
      firebaseModules.doc(db, "publicBookings", localBooking.id),
      toPublicBooking(localBooking)
    );
    await batch.commit();
    if (movedToCompleted) {
      showNotice("تم حفظ الحجز ونقله إلى «الخدمات المنفذة (تم)».");
    } else {
      showNotice(wasEditing ? "تم تحديث الحجز بنجاح." : "تم حفظ الحجز بنجاح.");
    }
  } catch (error) {
    if (isPermissionError(error)) {
      showNotice(
        "تم حفظ الحجز محليًا، لكن قاعدة البيانات رفضت الحفظ (نقص صلاحيات للحساب الحالي).",
        true
      );
      return;
    }
    enqueueBookingOp({ type: "upsert", id: localBooking.id, booking: localBooking });
    showNotice(`تم حفظ الحجز محليًا وسيُعاد المحاولة: ${error.message}`, true);
  }
}

function exportFilteredCsv() {
  const rows = getFilteredActiveBookings();
  const headers = [
    "الكنيسة",
    "المنطقة / العنوان",
    "التليفون",
    "تاريخ الخدمة",
    "المعاد",
    BOOKER_LABEL,
    "المرحلة العمرية",
    "الحالة",
    "ملاحظات"
  ];
  const lines = [
    headers,
    ...rows.map((item) => [
      item.church || "",
      item.area || "",
      item.phone || "",
      item.date || "",
      formatTime12Hour(item.time),
      item.bookedBy || "",
      normalizeAgesList(item.ages).map(formatAgeDisplay).join("، "),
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
  const suffix = monthFilter?.value ? `-${monthFilter.value}` : "";
  link.href = url;
  link.download = `bookings${suffix}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

tabActive?.addEventListener("pointerdown", () => switchTab("active"));
tabCompleted?.addEventListener("pointerdown", () => switchTab("completed"));

lockButton?.addEventListener("click", () => {
  clearOfflineAuthKeys();
  setLoggedOutFlag(true);
  resetState();
  try {
    firebaseModules?.signOut?.(auth)?.catch?.(() => {});
  } catch (_) {}
  if (appContent) appContent.hidden = true;
  if (authStatus) authStatus.hidden = false;
  if (authNotice) authNotice.textContent = "جارٍ التحويل إلى صفحة تسجيل الدخول...";
  window.location.replace("index.html");
});

selectPrimaryBtn?.addEventListener("click", () => {
  selectAllPrimary();
});

selectSeminarsBtn?.addEventListener("click", () => {
  selectAllSeminars();
});

clearAgesBtn?.addEventListener("click", () => setAgesSelection([]));

confirmConflictSaveBtn?.addEventListener("click", async () => {
  if (!pendingConflictBooking) return;
  const bookingToSave = pendingConflictBooking;
  const wasEditing = pendingConflictWasEditing;
  hideConflictAlert();
  await commitBooking(bookingToSave, wasEditing);
});

dismissConflictBtn?.addEventListener("click", () => {
  hideConflictAlert();
  form?.elements.date?.focus();
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isReady) {
    showNotice("انتظر حتى يتم الاتصال بقاعدة البيانات.", true);
    return;
  }
  ensureAreaInput();
  const data = new FormData(form);
  const ages = normalizeAgesList(data.getAll("ages"));
  if (ages.length === 0) {
    showNotice("اختر مرحلة عمرية واحدة على الأقل.", true);
    form.querySelector('input[name="ages"]')?.focus();
    return;
  }

  const existingBooking = bookings.find((booking) => booking.id === editingId);
  if (editingId && !existingBooking) {
    showNotice("تعذر العثور على الحجز الذي تريد تعديله.", true);
    return;
  }

  const selectedStatus = existingBooking ? normalizeStatus(existingBooking) : "قيد التنفيذ";

  const booking = {
    id: editingId || createBookingId(),
    church: String(data.get("church") || "").trim(),
    area: String(form.elements.area?.value ?? data.get("area") ?? "").trim(),
    phone: String(data.get("phone") || "").trim(),
    date: String(data.get("date") || ""),
    time: String(data.get("time") || ""),
    bookedBy: String(data.get("bookedBy") || "").trim(),
    status: selectedStatus,
    notes: String(data.get("notes") || "").trim(),
    ages,
    completed: selectedStatus === "تم",
    createdAt: existingBooking?.createdAt || (canUseOnlineFirebase() ? firebaseModules.serverTimestamp() : Date.now())
  };

  const wasEditing = editingId !== null;
  if (selectedStatus !== "تم") {
    const conflicts = findConflictingBookings(booking);
    if (conflicts.length > 0) {
      showConflictAlert(conflicts, booking, wasEditing);
      return;
    }
  }

  hideConflictAlert();
  await commitBooking(booking, wasEditing);
});

cancelEdit?.addEventListener("click", resetForm);
search?.addEventListener("input", renderBookings);
monthFilter?.addEventListener("change", renderBookings);
sortOrder?.addEventListener("change", renderBookings);
completedSearch?.addEventListener("input", renderBookings);
completedMonthFilter?.addEventListener("change", renderBookings);
exportCsvBtn?.addEventListener("click", exportFilteredCsv);
printTableBtn?.addEventListener("click", () => window.print());

window.addEventListener("online", () => {
  if (isOfflineSession && auth?.currentUser && !isLoggedOutFlag()) {
    isOfflineSession = false;
    handleAuthState(auth.currentUser).catch(() => {});
    return;
  }
  showConnectionStatus("متصل بقاعدة البيانات؛ جارٍ المزامنة...");
  flushOfflineQueue().catch(() => {});
});
window.addEventListener("offline", () => {
  showConnectionStatus("وضع أوفلاين؛ التعديلات تُحفظ محليًا.", true);
});

applyWideLayoutStyles();
ensureSyncButton();
cleanNotesPlaceholder();
renameBookerLabels();
ensureAreaInput();
ensureAreaColumnHeader();
syncStaticAgeCheckboxes();

async function initializeFirebase() {
  const fallbackTimer = setTimeout(() => {
    if (authStatus && !authStatus.hidden) {
      if (!navigator.onLine && !isLoggedOutFlag() && openOfflineFallbackApp()) {
        return;
      }
      if (authNotice) {
        authNotice.textContent = "استغرق التحقق من تسجيل الدخول وقتًا أطول من المعتاد. افتح Console (F12) أو أعد تحميل الصفحة.";
      }
    }
  }, 6000);

  try {
    const [appModule, authModule, firestoreModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js")
    ]);
    firebaseModules = { ...appModule, ...authModule, ...firestoreModule };
    firebaseApp = firebaseModules.initializeApp(firebaseConfig);
    auth = firebaseModules.getAuth(firebaseApp);
    db = firebaseModules.getFirestore(firebaseApp);
    updateSyncButtonState();
    firebaseModules.onAuthStateChanged(auth, (user) => {
      clearTimeout(fallbackTimer);
      handleAuthState(user);
    });
  } catch (error) {
    clearTimeout(fallbackTimer);
    if (!isLoggedOutFlag() && openOfflineFallbackApp()) {
      return;
    }
    if (authNotice) {
      authNotice.textContent = `تعذر تحميل خدمة تسجيل الدخول: ${error.message}`;
    }
  }
}

initializeFirebase();
