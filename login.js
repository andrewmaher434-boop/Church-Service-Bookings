import { firebaseConfig } from "./firebase-config.js";

const form = document.querySelector("#login-form");
const emailInput = document.querySelector("#login-email");
const passwordInput = document.querySelector("#login-password");
const submitBtn = document.querySelector("#login-submit");
const noticeEl = document.querySelector("#login-notice");

let redirecting = false;

function showLoginNotice(msg, isError = true) {
  noticeEl.textContent = msg;
  noticeEl.classList.toggle("error", isError);
}

async function initLogin() {
  try {
    const [appModule, authModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js")
    ]);

    const app = appModule.initializeApp(firebaseConfig);
    const auth = authModule.getAuth(app);

    authModule.onAuthStateChanged(auth, (user) => {
      if (user && user.email && !redirecting) {
        redirecting = true;
        window.location.replace("bookings.html");
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (redirecting) return;

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      submitBtn.disabled = true;
      showLoginNotice("جارٍ تسجيل الدخول...", false);

      try {
        await authModule.signInWithEmailAndPassword(auth, email, password);
        redirecting = true;
        window.location.replace("bookings.html");
      } catch (error) {
        submitBtn.disabled = false;
        showLoginNotice(`تعذر تسجيل الدخول: ${error.message}`, true);
      }
    });
  } catch (error) {
    showLoginNotice(`تعذر تحميل خدمة الدخول: ${error.message}`, true);
  }
}

initLogin();
