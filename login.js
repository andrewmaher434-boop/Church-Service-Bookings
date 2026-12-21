import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  signInAnonymously,
  sendPasswordResetEmail,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const ADMIN_EMAIL = 'andrewmaher434@gmail.com';
const DASHBOARD_URL = './bookings.html';
const OFFLINE_AUTH_MSG =
  'لا يوجد اتصال بالإنترنت لإتمام تسجيل الدخول. تأكد من الاتصال، أو افتح bookings.html مباشرة إن كنت مسجّلًا سابقًا على هذا الجهاز.';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = (id) => document.getElementById(id);
const normEmail = (v) => String(v || '').trim().toLowerCase();
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(v));

let redirected = false;
let resetCooldownTimer = null;

function setNotice(text, isError = false) {
  const el = $('login-notice');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('error', isError);
}

function isNetworkError(e) {
  return !navigator.onLine || e?.code === 'auth/network-request-failed';
}

function mapAuthError(e) {
  if (isNetworkError(e)) return OFFLINE_AUTH_MSG;
  const map = {
    'auth/invalid-credential': 'بيانات الدخول غير صحيحة.',
    'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة.',
    'auth/user-not-found': 'هذا البريد غير مسجل في Authentication بعد.',
    'auth/too-many-requests': 'تم إرسال طلبات كثيرة جدًا؛ انتظر قليلًا ثم أعد المحاولة.',
    'permission-denied': 'لا توجد صلاحية؛ راجع قواعد Firestore.'
  };
  return map[e?.code] || e?.message || 'حدث خطأ.';
}

function setBusy(busy) {
  const loginBtn = $('login-submit');
  const reqBtn = $('request-access-btn');
  const resetBtn = $('reset-password-btn');
  if (loginBtn) loginBtn.disabled = busy;
  if (reqBtn) reqBtn.disabled = busy;
  if (resetBtn) resetBtn.disabled = busy || Boolean(resetCooldownTimer);
}

function startResetCooldown(seconds = 60) {
  clearInterval(resetCooldownTimer);
  const btn = $('reset-password-btn');
  if (!btn) return;
  let remaining = seconds;
  btn.disabled = true;
  const baseText = 'نسيت كلمة المرور / إرسال رابط تعيين';
  btn.textContent = `${baseText} (${remaining}s)`;

  resetCooldownTimer = setInterval(() => {
    remaining -= 1;
    if (remaining <= 0) {
      clearInterval(resetCooldownTimer);
      resetCooldownTimer = null;
      btn.disabled = false;
      btn.textContent = baseText;
    } else {
      btn.textContent = `${baseText} (${remaining}s)`;
    }
  }, 1000);
}

async function resolveRole(user) {
  if (!user || user.isAnonymous) return null;
  const email = normEmail(user.email);
  if (email === normEmail(ADMIN_EMAIL)) return 'admin';
  if (!navigator.onLine) return 'cached';
  if (email) {
    try {
      const snap = await getDoc(doc(db, 'email_roles', email));
      if (snap.exists() && snap.data()?.role) return snap.data().role;
    } catch (_) {}
  }
  try {
    const uSnap = await getDoc(doc(db, 'users', user.uid));
    if (uSnap.exists() && uSnap.data()?.role) return uSnap.data().role;
  } catch (_) {}
  return 'viewer';
}

function syncOfflineBanner() {
  if (!navigator.onLine && !redirected) {
    setNotice(OFFLINE_AUTH_MSG, true);
  }
}

$('login-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = normEmail($('login-email')?.value);
  const password = $('login-password')?.value || '';
  if (!validEmail(email) || !password) {
    setNotice('أدخل البريد الإلكتروني وكلمة المرور.', true);
    return;
  }
  if (!navigator.onLine) {
    setNotice(OFFLINE_AUTH_MSG, true);
    return;
  }
  setBusy(true);
  setNotice('جارٍ تسجيل الدخول...', false);
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    const role = await resolveRole(cred.user);
    await setDoc(
      doc(db, 'users', cred.user.uid),
      {
        email,
        role: role === 'admin' ? 'admin' : (role === 'editor' ? 'editor' : 'viewer'),
        updatedAt: Date.now()
      },
      { merge: true }
    ).catch(() => {});
    redirected = true;
    window.location.replace(DASHBOARD_URL);
  } catch (err) {
    console.error('Login error:', err);
    setNotice(mapAuthError(err), true);
  } finally {
    setBusy(false);
  }
});

$('request-access-btn')?.addEventListener('click', async () => {
  const name = String($('requester-name')?.value || '').trim();
  const email = normEmail($('login-email')?.value);
  if (name.length < 3) {
    setNotice('اكتب الاسم الكامل (3 أحرف على الأقل) قبل إرسال الطلب.', true);
    $('requester-name')?.focus();
    return;
  }
  if (!validEmail(email)) {
    setNotice('اكتب بريدًا إلكترونيًا صحيحًا لإرسال طلب الانضمام.', true);
    $('login-email')?.focus();
    return;
  }
  if (!navigator.onLine) {
    setNotice('لا يوجد اتصال بالإنترنت لإرسال طلب الانضمام.', true);
    return;
  }
  setBusy(true);
  try {
    if (!auth.currentUser) await signInAnonymously(auth);
    const uid = auth.currentUser.uid;
    const docId = `${email.replace(/[^a-z0-9._-]/g, '_')}_${uid.slice(0, 8)}`;
    await setDoc(doc(db, 'access_requests', docId), {
      name,
      email,
      role: 'editor',
      status: 'pending',
      uid,
      createdAt: Date.now()
    });
    setNotice('تم إرسال طلب الانضمام؛ انتظر موافقة الأدمن.');
  } catch (err) {
    setNotice(mapAuthError(err), true);
  } finally {
    setBusy(false);
  }
});

$('reset-password-btn')?.addEventListener('click', async () => {
  const email = normEmail($('login-email')?.value);
  if (!validEmail(email)) {
    setNotice('اكتب البريد الإلكتروني أولًا لإرسال رابط تعيين/تغيير كلمة المرور.', true);
    $('login-email')?.focus();
    return;
  }
  if (!navigator.onLine) {
    setNotice('لا يوجد اتصال بالإنترنت لإرسال رابط تعيين كلمة المرور.', true);
    return;
  }
  setBusy(true);
  try {
    await sendPasswordResetEmail(auth, email);
    setNotice(`تم إرسال رابط تعيين/تغيير كلمة المرور إلى ${email}.`);
    startResetCooldown(60);
  } catch (err) {
    setNotice(mapAuthError(err), true);
  } finally {
    setBusy(false);
  }
});

window.addEventListener('offline', syncOfflineBanner);
window.addEventListener('online', () => {
  if (!redirected) setNotice('عاد الاتصال بالإنترنت؛ يمكنك تسجيل الدخول الآن.', false);
});

onAuthStateChanged(auth, async (user) => {
  if (!user || user.isAnonymous || redirected) {
    syncOfflineBanner();
    return;
  }
  const role = await resolveRole(user);
  if (role === 'admin' || role === 'editor' || role === 'cached') {
    redirected = true;
    window.location.replace(DASHBOARD_URL);
  }
});
