import { firebaseConfig } from "./firebase-config.js";

const loginForm = document.querySelector("#login-form");
const loginEmail = document.querySelector("#login-email");
const loginPassword = document.querySelector("#login-password");
const loginNotice = document.querySelector("#login-notice");
const loginButton = loginForm.querySelector('button[type="submit"]');
let auth;
let firebaseModules;
let firebaseInitialized = false;
let loginAttempt = 0;

function openBookingsPage() {
  window.location.replace("bookings.html");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!firebaseInitialized) {
    loginNotice.textContent = "خدمة تسجيل الدخول غير متاحة حاليًا. حدّث الصفحة وحاول مرة أخرى.";
    return;
  }

  const currentAttempt = ++loginAttempt;
  loginButton.disabled = true;
  loginNotice.textContent = "جارٍ تسجيل الدخول...";
  const pendingNoticeTimer = setTimeout(() => {
    if (currentAttempt !== loginAttempt) return;
    loginNotice.textContent =
      "تسجيل الدخول متأخر عن المعتاد. تحقق من اتصال الإنترنت أو جرّب شبكة أخرى؛ قد يكون الاتصال بخدمة Firebase محجوبًا.";
    loginButton.disabled = false;
  }, 15000);
  try {
    await firebaseModules.signInWithEmailAndPassword(
      auth,
      loginEmail.value.trim(),
      loginPassword.value
    );
    openBookingsPage();
  } catch (error) {
    if (currentAttempt === loginAttempt) {
      loginNotice.textContent = `تعذر تسجيل الدخول: ${error.message}`;
      loginPassword.select();
    }
  } finally {
    clearTimeout(pendingNoticeTimer);
    if (currentAttempt === loginAttempt) loginButton.disabled = false;
  }
});

async function initializeFirebase() {
  try {
    const [appModule, authModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js")
    ]);
    firebaseModules = { ...appModule, ...authModule };
    const app = firebaseModules.initializeApp(firebaseConfig);
    auth = firebaseModules.getAuth(app);
    firebaseInitialized = true;
    firebaseModules.onAuthStateChanged(auth, (user) => {
      if (user?.email) openBookingsPage();
    });
  } catch (error) {
    loginNotice.textContent = `تعذر تحميل خدمة تسجيل الدخول: ${error.message}`;
  }
}

initializeFirebase();
