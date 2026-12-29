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

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function setNotice(message, isError = false) {
  if (!noticeEl) return;
  noticeEl.textContent = message;
  noticeEl.classList.toggle("error", isError);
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
    return Boolean(localStorage.getItem(OFFLINE_CACHE_KEY));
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

function enterOfflineFallback(emailInputValue = "") {
  const sess = loadOfflineSession();
  const normEmail = normalizeEmail(emailInputValue || sess?.email || "");
  if (emailInputValue && sess?.email && normEmail !== sess.email) return false;

  const cachedRole = loadOfflineRole(normEmail, sess?.uid);
  const role =
    cachedRole?.role ||
    (normEmail === BOOTSTRAP_ADMIN_EMAIL ? "admin" : sess?.isAnonymous ? "viewer" : "viewer");

  if (!sess && !cachedRole && !hasOfflineSnapshot()) return false;

  saveOfflineSession({
    email: normEmail,
    uid: sess?.uid || cachedRole?.uid || "offline-user",
    isAnonymous: Boolean(sess?.isAnonymous)
  });

  if (sess?.isAnonymous || role === "viewer") {
    window.location.replace("./visitors.html");
  } else {
    window.location.replace("./bookings.html");
  }
  return true;
}

async function resolveUserRole(user) {
  if (!user || user.isAnonymous) return "viewer";
  const email = normalizeEmail(user.email);
  if (email === BOOTSTRAP_ADMIN_EMAIL) return "admin";

  const cached = loadOfflineRole(email, user.uid);
  if (!navigator.onLine && cached?.role) {
    return cached.role;
  }

  let fetched = false;
  try {
    if (email) {
      const emailRoleSnap = await getDoc(doc(db, "email_roles", email));
      fetched = true;
      if (emailRoleSnap.exists()) {
        const role = String(emailRoleSnap.data()?.role || "").toLowerCase();
        if (role === "admin" || role === "editor") return role;
      }
    }
  } catch (err) {
    console.warn("Failed to read email_roles:", err);
  }

  try {
    const userSnap = await getDoc(doc(db, "users", user.uid));
    fetched = true;
    if (userSnap.exists()) {
      const role = String(userSnap.data()?.role || "").toLowerCase();
      if (role === "admin" || role === "editor") return role;
    }
  } catch (err) {
    console.warn("Failed to read users doc:", err);
  }

  if (!fetched && cached?.role) return cached.role;
  return "viewer";
}

async function syncUserProfile(user) {
  if (!user || user.isAnonymous || !navigator.onLine) return;

  const email = normalizeEmail(user.email);
  const userRef = doc(db, "users", user.uid);

  try {
    const existing = await getDoc(userRef);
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

    await setDoc(userRef, payload, { merge: true });
  } catch (err) {
    if (err?.code !== "permission-denied") {
      console.warn("Failed to sync user profile:", err);
    }
  }
}

async function routeSignedInUser(user) {
  if (!user) return;

  saveOfflineSession(user);

  if (user.isAnonymous) {
    saveOfflineRole(user, "viewer");
    window.location.replace("./visitors.html");
    return;
  }

  await syncUserProfile(user);
  const role = await resolveUserRole(user);
  saveOfflineRole(user, role);

  if (role === "admin" || role === "editor") {
    window.location.replace("./bookings.html");
  } else {
    window.location.replace("./visitors.html");
  }
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = normalizeEmail(emailInput?.value);
  const password = String(passwordInput?.value || "");

  if (!email || !password) {
    setNotice("من فضلك أدخل البريد الإلكتروني وكلمة المرور.", true);
    return;
  }

  if (loginForm) loginForm.dataset.submitting = "1";
  setNotice("جارٍ تسجيل الدخول...");
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await routeSignedInUser(cred.user);
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      setNotice("بيانات الدخول غير صحيحة.", true);
    } else if (code === "auth/network-request-failed" && enterOfflineFallback(email)) {
      return;
    } else if (code === "auth/network-request-failed") {
      setNotice("تعذر الاتصال بالشبكة. تحقق من الإنترنت وحاول مرة أخرى.", true);
    } else {
      setNotice("تعذر تسجيل الدخول حاليًا.", true);
    }
  } finally {
    if (loginForm) delete loginForm.dataset.submitting;
  }
});

guestButton?.addEventListener("click", async () => {
  setNotice("جارٍ الدخول كزائر...");
  try {
    const cred = await signInAnonymously(auth);
    await routeSignedInUser(cred.user);
  } catch (err) {
    if (err?.code === "auth/network-request-failed" && hasOfflineSnapshot()) {
      window.location.replace("./visitors.html");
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
  } catch (err) {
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
  if (!user) return;
  const onLoginPage =
    window.location.pathname.endsWith("/login.html") ||
    window.location.pathname.endsWith("/index.html") ||
    window.location.pathname.endsWith("/");
  if (onLoginPage && !loginForm?.dataset.submitting) {
    await routeSignedInUser(user);
  }
});

window.logoutCurrentUser = async function logoutCurrentUser() {
  clearOfflineAuthKeys();
  try {
    await signOut(auth);
  } catch (_) {}
  window.location.replace("./login.html");
};
