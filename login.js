import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInAnonymously,
  sendPasswordResetEmail,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const BOOTSTRAP_ADMIN_EMAIL = "andrewmaher434@gmail.com";
const OFFLINE_SESSION_KEY = "church-bookings-session-v1";
const OFFLINE_ROLE_KEY = "church-bookings-role-v1";
const OFFLINE_CACHE_KEY = "church-bookings-cache-v1";
const LEGACY_CACHE_KEY = "church-service-bookings-cache-v1";
const LOGGED_OUT_FLAG_KEY = "church-bookings-logged-out-v1";

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const loginForm = document.getElementById("login-form");
const emailInput = document.getElementById("login-email");
const passwordInput = document.getElementById("login-password");
const guestButton = document.getElementById("guest-login-button");
const resetButton = document.getElementById("reset-password-button");
const requestForm = document.getElementById("access-request-form");
const requestNameInput = document.getElementById("request-name");
const requestEmailInput = document.getElementById("request-email");
const noticeEl = document.getElementById("auth-notice");

let isRouting = false;

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function setNotice(message, isError = false) {
  if (!noticeEl) return;
  noticeEl.textContent = message;
  noticeEl.classList.toggle("error", isError);
}

function withTimeout(promise, ms = 3000) {
  return Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(null), ms))
  ]);
}

function rejectAfter(promise, ms = 4500, code = "auth/timeout") {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => {
        const err = new Error("Request timed out");
        err.code = code;
        reject(err);
      }, ms)
    )
  ]);
}

function setLoggedOutFlag(val) {
  try {
    if (val) sessionStorage.setItem(LOGGED_OUT_FLAG_KEY, "1");
    else sessionStorage.removeItem(LOGGED_OUT_FLAG_KEY);
  } catch (_) {}
}

function isLoggedOutFlag() {
  try {
    return sessionStorage.getItem(LOGGED_OUT_FLAG_KEY) === "1";
  } catch (_) {
    return false;
  }
}

function saveOfflineSession(user) {
  try {
    localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify({
      email: normalizeEmail(user?.email || ""),
      uid: String(user?.uid || ""),
      isAnonymous: Boolean(user?.isAnonymous),
      savedAt: Date.now()
    }));
  } catch (_) {}
}

function loadOfflineSession() {
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_SESSION_KEY) || "null");
  } catch (_) {
    return null;
  }
}

function saveOfflineRole(user, role) {
  try {
    localStorage.setItem(OFFLINE_ROLE_KEY, JSON.stringify({
      email: normalizeEmail(user?.email || ""),
      uid: String(user?.uid || ""),
      role: role || "viewer",
      savedAt: Date.now()
    }));
  } catch (_) {}
}

function loadOfflineRole(email, uid) {
  try {
    const raw = JSON.parse(localStorage.getItem(OFFLINE_ROLE_KEY) || "null");
    if (!raw) return null;
    const normEmail = normalizeEmail(email);
    const match = (normEmail && raw.email === normEmail) || (uid && raw.uid === uid);
    return match ? raw : null;
  } catch (_) {
    return null;
  }
}

function hasOfflineSnapshot() {
  try {
    return Boolean(
      localStorage.getItem(OFFLINE_CACHE_KEY) ||
      localStorage.getItem(LEGACY_CACHE_KEY)
    );
  } catch (_) {
    return false;
  }
}

function clearOfflineAuthKeys() {
  try {
    localStorage.removeItem(OFFLINE_SESSION_KEY);
    localStorage.removeItem(OFFLINE_ROLE_KEY);
  } catch (_) {}
}

function roleToTarget(role, isAnonymous = false) {
  if (isAnonymous) return "./visitors.html";
  return role === "admin" || role === "editor" ? "./bookings.html" : "./visitors.html";
}

function navigateOnce(target) {
  if (isRouting) return;
  isRouting = true;
  window.location.replace(target);
}

function enterOfflineFallback(emailInputValue = "") {
  const sess = loadOfflineSession();
  const normEmail = normalizeEmail(emailInputValue || sess?.email || "");
  if (emailInputValue && sess?.email && normEmail !== sess.email) return false;

  const cachedRole = loadOfflineRole(normEmail, sess?.uid);
  const role =
    cachedRole?.role ||
    (normEmail === BOOTSTRAP_ADMIN_EMAIL ? "admin" : "viewer");

  if (!sess && !cachedRole && !hasOfflineSnapshot()) return false;

  setLoggedOutFlag(false);
  saveOfflineSession({
    email: normEmail,
    uid: sess?.uid || cachedRole?.uid || "offline-user",
    isAnonymous: Boolean(sess?.isAnonymous)
  });

  navigateOnce(roleToTarget(role, Boolean(sess?.isAnonymous)));
  return true;
}

function getFastCachedRole(user) {
  const email = normalizeEmail(user?.email);
  if (email === BOOTSTRAP_ADMIN_EMAIL) return "admin";
  const cached = loadOfflineRole(email, user?.uid)?.role;
  return cached || null;
}

async function resolveUserRole(user) {
  if (!user || user.isAnonymous) return "viewer";
  const email = normalizeEmail(user.email);
  if (email === BOOTSTRAP_ADMIN_EMAIL) return "admin";

  const cached = loadOfflineRole(email, user.uid);
  if (!navigator.onLine && cached?.role) return cached.role;

  let fetched = false;
  try {
    if (email) {
      const emailRoleSnap = await withTimeout(getDoc(doc(db, "email_roles", email)), 2500);
      if (emailRoleSnap) {
        fetched = true;
        if (emailRoleSnap.exists()) {
          const role = String(emailRoleSnap.data()?.role || "").toLowerCase();
          if (role === "admin" || role === "editor") return role;
        }
      }
    }
  } catch (_) {}

  try {
    const userSnap = await withTimeout(getDoc(doc(db, "users", user.uid)), 2500);
    if (userSnap) {
      fetched = true;
      if (userSnap.exists()) {
        const role = String(userSnap.data()?.role || "").toLowerCase();
        if (role === "admin" || role === "editor") return role;
      }
    }
  } catch (_) {}

  if (!fetched && cached?.role) return cached.role;
  return "viewer";
}

function syncUserProfileInBackground(user) {
  if (!user || user.isAnonymous || !navigator.onLine) return;
  const email = normalizeEmail(user.email);
  const userRef = doc(db, "users", user.uid);

  setTimeout(() => {
    getDoc(userRef)
      .then((existing) => {
        const payload = {
          uid: user.uid,
          email,
          displayName: user.displayName || email.split("@")[0] || "",
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        if (!existing.exists()) {
          payload.role = "viewer";
          payload.createdAt = serverTimestamp();
        }
        return setDoc(userRef, payload, { merge: true });
      })
      .catch(() => {});
  }, 0);
}

async function routeSignedInUser(user) {
  if (!user || isRouting) return;
  setLoggedOutFlag(false);
  saveOfflineSession(user);

  if (user.isAnonymous) {
    saveOfflineRole(user, "viewer");
    navigateOnce("./visitors.html");
    return;
  }

  const fastRole = getFastCachedRole(user);
  syncUserProfileInBackground(user);

  if (fastRole) {
    navigateOnce(roleToTarget(fastRole, false));
    resolveUserRole(user)
      .then((freshRole) => saveOfflineRole(user, freshRole))
      .catch(() => {});
    return;
  }

  const role = await resolveUserRole(user);
  saveOfflineRole(user, role);
  navigateOnce(roleToTarget(role, false));
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (isRouting) return;

  const email = normalizeEmail(emailInput?.value);
  const password = String(passwordInput?.value || "");

  if (!email || !password) {
    setNotice("من فضلك أدخل البريد الإلكتروني وكلمة المرور.", true);
    return;
  }

  if (!navigator.onLine) {
    if (enterOfflineFallback(email)) return;
    setNotice("أنت غير متصل بالإنترنت ولا توجد جلسة محفوظة لهذا الحساب.", true);
    return;
  }

  if (loginForm) loginForm.dataset.submitting = "1";
  setNotice("جارٍ تسجيل الدخول...");
  try {
    const cred = await rejectAfter(
      signInWithEmailAndPassword(auth, email, password),
      4500,
      "auth/timeout"
    );
    await routeSignedInUser(cred.user);
  } catch (err) {
    const code = err?.code || "";
    if (
      code === "auth/invalid-credential" ||
      code === "auth/wrong-password" ||
      code === "auth/user-not-found"
    ) {
      setNotice("بيانات الدخول غير صحيحة.", true);
    } else if (
      (code === "auth/network-request-failed" || code === "auth/timeout") &&
      enterOfflineFallback(email)
    ) {
      return;
    } else if (code === "auth/network-request-failed" || code === "auth/timeout") {
      setNotice("الشبكة بطيئة أو مقطوعة. حاول مرة أخرى.", true);
    } else {
      setNotice("تعذر تسجيل الدخول حاليًا.", true);
    }
  } finally {
    if (loginForm) delete loginForm.dataset.submitting;
  }
});

guestButton?.addEventListener("click", async () => {
  if (isRouting) return;

  if (!navigator.onLine) {
    if (hasOfflineSnapshot()) {
      setLoggedOutFlag(false);
      navigateOnce("./visitors.html");
      return;
    }
    setNotice("أنت غير متصل بالإنترنت ولا توجد نسخة محفوظة للزوار.", true);
    return;
  }

  setNotice("جارٍ الدخول كزائر...");
  try {
    const cred = await rejectAfter(signInAnonymously(auth), 4500, "auth/timeout");
    await routeSignedInUser(cred.user);
  } catch (err) {
    if (
      (err?.code === "auth/network-request-failed" || err?.code === "auth/timeout") &&
      hasOfflineSnapshot()
    ) {
      setLoggedOutFlag(false);
      navigateOnce("./visitors.html");
      return;
    }
    setNotice("تعذر الدخول كزائر حاليًا.", true);
  }
});

resetButton?.addEventListener("click", async () => {
  const email = normalizeEmail(emailInput?.value);
  if (!email) {
    setNotice("اكتب البريد الإلكتروني أولًا لإرسال رابط استعادة كلمة المرور.", true);
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    setNotice("تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك.");
  } catch (_) {
    setNotice("تعذر إرسال رابط إعادة التعيين. تأكد من صحة البريد.", true);
  }
});

requestForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = String(requestNameInput?.value || "").trim();
  const email = normalizeEmail(requestEmailInput?.value);

  if (name.length < 3 || email.length < 5) {
    setNotice("أدخل الاسم والبريد الإلكتروني بشكل صحيح.", true);
    return;
  }

  setNotice("جارٍ إرسال طلب الانضمام...");
  try {
    let actor = auth.currentUser;
    if (!actor) {
      const anonCred = await signInAnonymously(auth);
      actor = anonCred.user;
    }
    await addDoc(collection(db, "access_requests"), {
      uid: actor.uid,
      name,
      email,
      role: "editor",
      status: "pending",
      createdAt: serverTimestamp()
    });
    requestForm.reset();
    setNotice("تم إرسال طلب الانضمام بنجاح. سيتم مراجعته من الأدمن.");
  } catch (err) {
    if (err?.code === "permission-denied") {
      setNotice("تم رفض إرسال الطلب بموجب قواعد الصلاحيات.", true);
    } else {
      setNotice("تعذر إرسال طلب الانضمام حاليًا.", true);
    }
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user || isLoggedOutFlag() || isRouting) return;
  const onLoginPage =
    window.location.pathname.endsWith("/login.html") ||
    window.location.pathname.endsWith("/index.html") ||
    window.location.pathname.endsWith("/");
  if (onLoginPage && !loginForm?.dataset.submitting) {
    await routeSignedInUser(user);
  }
});

window.logoutCurrentUser = function logoutCurrentUser() {
  clearOfflineAuthKeys();
  setLoggedOutFlag(true);
  isRouting = false;
  try {
    signOut(auth).catch(() => {});
  } catch (_) {}
  window.location.replace("./login.html");
};
