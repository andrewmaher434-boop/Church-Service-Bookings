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

async function resolveUserRole(user) {
  if (!user || user.isAnonymous) return "viewer";
  const email = normalizeEmail(user.email);
  if (email === BOOTSTRAP_ADMIN_EMAIL) return "admin";

  try {
    if (email) {
      const emailRoleSnap = await getDoc(doc(db, "email_roles", email));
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
    if (userSnap.exists()) {
      const role = String(userSnap.data()?.role || "").toLowerCase();
      if (role === "admin" || role === "editor") return role;
    }
  } catch (err) {
    console.warn("Failed to read users doc:", err);
  }

  return "viewer";
}

async function syncUserProfile(user) {
  if (!user || user.isAnonymous) return;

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

  if (user.isAnonymous) {
    window.location.replace("./visitors.html");
    return;
  }

  await syncUserProfile(user);
  const role = await resolveUserRole(user);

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

  setNotice("جارٍ تسجيل الدخول...");
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await routeSignedInUser(cred.user);
  } catch (err) {
    const code = err?.code || "";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      setNotice("بيانات الدخول غير صحيحة.", true);
    } else if (code === "auth/network-request-failed") {
      setNotice("تعذر الاتصال بالشبكة. تحقق من الإنترنت وحاول مرة أخرى.", true);
    } else {
      setNotice("تعذر تسجيل الدخول حاليًا.", true);
    }
  }
});

guestButton?.addEventListener("click", async () => {
  setNotice("جارٍ الدخول كزائر...");
  try {
    const cred = await signInAnonymously(auth);
    await routeSignedInUser(cred.user);
  } catch (err) {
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
  await signOut(auth);
  window.location.replace("./login.html");
};
