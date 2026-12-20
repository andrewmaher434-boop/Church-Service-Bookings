import { getAuth, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const ADMIN_EMAIL = 'andrewmaher434@gmail.com';
const normEmail = (v) => String(v || '').trim().toLowerCase();
const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(v));
const roleLabel = (r) => (r === 'admin' ? 'أدمن كامل' : r === 'editor' ? 'محرر' : 'زائر');

export function initAdminRoles(app, currentUser, onNotice = () => {}) {
  const auth = getAuth(app);
  const db = getFirestore(app);
  const $ = (id) => document.getElementById(id);

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  async function sendReset(email, btn = null) {
    const clean = normEmail(email);
    if (!validEmail(clean)) {
      onNotice('البريد الإلكتروني غير صالح لإرسال رابط الباسورد.', true);
      return;
    }
    const prev = btn ? btn.textContent : '';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'جارٍ الإرسال...';
    }
    try {
      await sendPasswordResetEmail(auth, clean);
      onNotice(`تم إرسال رابط تعيين/تغيير كلمة المرور إلى ${clean}.`);
    } catch (e) {
      onNotice(e?.code === 'auth/too-many-requests'
        ? 'تم إرسال طلبات كثيرة جدًا؛ انتظر قليلًا ثم أعد المحاولة.'
        : (e?.message || 'تعذر إرسال رابط الباسورد.'), true);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = prev || 'تغيير الباسورد';
      }
    }
  }

  async function renderEmailRoles() {
    const box = $('email-role-list');
    if (!box) return;
    const snap = await getDocs(collection(db, 'email_roles'));
    const docs = snap.docs.filter((d) => normEmail(d.id) !== normEmail(ADMIN_EMAIL));
    box.innerHTML = '';
    if (!docs.length) {
      box.textContent = 'لا توجد صلاحيات مضافة بالبريد الإلكتروني حتى الآن.';
      return;
    }
    docs.forEach((d) => {
      const data = d.data() || {};
      const email = normEmail(data.email || d.id);
      const name = String(data.name || '').trim();
      const role = data.role === 'admin' ? 'admin' : 'editor';
      const label = name ? `${name} (${email})` : email;

      const row = document.createElement('div');
      row.className = 'permission-row';
      row.innerHTML = `
        <div><strong>${esc(label)}</strong> — ${esc(roleLabel(role))}</div>
        <div class="actions">
          <select data-role>
            <option value="editor" ${role === 'editor' ? 'selected' : ''}>محرر (Editor)</option>
            <option value="admin" ${role === 'admin' ? 'selected' : ''}>أدمن كامل (Admin)</option>
          </select>
          <button type="button" data-save>تعديل الصلاحية</button>
          <button type="button" data-reset>تغيير الباسورد</button>
          <button type="button" data-remove>سحب الصلاحية</button>
        </div>
      `;

      row.querySelector('[data-save]').onclick = async () => {
        const nextRole = row.querySelector('[data-role]').value === 'admin' ? 'admin' : 'editor';
        await setDoc(doc(db, 'email_roles', email), { email, name: name || null, role: nextRole, updatedAt: Date.now() });
        await renderEmailRoles();
        onNotice(`تم تعديل صلاحية ${label} إلى ${roleLabel(nextRole)}.`);
      };

      const resetBtn = row.querySelector('[data-reset]');
      resetBtn.onclick = () => sendReset(email, resetBtn);

      row.querySelector('[data-remove]').onclick = async () => {
        await deleteDoc(doc(db, 'email_roles', email));
        await renderEmailRoles();
        onNotice(`تم سحب الصلاحية من ${label}.`);
      };
      box.appendChild(row);
    });
  }

  async function renderUsers() {
    await renderEmailRoles();
    const box = $('user-list');
    if (!box) return;
    const snap = await getDocs(collection(db, 'users'));
    const users = snap.docs
      .filter((d) => d.id !== currentUser.uid)
      .filter((d) => Boolean(String(d.data()?.email || '').trim()));
    box.innerHTML = '';
    if (!users.length) {
      box.textContent = 'لا توجد حسابات بريد إلكتروني مسجلة أخرى.';
      return;
    }
    users.forEach((d) => {
      const u = d.data() || {};
      const email = normEmail(u.email);
      const name = String(u.name || '').trim();
      const editor = u.role === 'editor';
      const label = name ? `${name} (${email})` : email;

      const row = document.createElement('div');
      row.className = 'permission-row';
      row.innerHTML = `
        <span>${esc(label)}</span>
        <div class="actions">
          <button type="button" data-toggle>${editor ? 'سحب صلاحية التحرير' : 'منح صلاحية التحرير'}</button>
          <button type="button" data-reset>تغيير الباسورد</button>
          <button type="button" data-delete>إزالة</button>
        </div>
      `;

      row.querySelector('[data-toggle]').onclick = async () => {
        const nextRole = editor ? 'viewer' : 'editor';
        await setDoc(doc(db, 'users', d.id), { name: name || null, email, role: nextRole }, { merge: true });
        if (editor) await deleteDoc(doc(db, 'email_roles', email)).catch(() => {});
        else await setDoc(doc(db, 'email_roles', email), { email, name: name || null, role: 'editor', updatedAt: Date.now() });
        await renderUsers();
      };

      const resetBtn = row.querySelector('[data-reset]');
      resetBtn.onclick = () => sendReset(email, resetBtn);

      row.querySelector('[data-delete]').onclick = async () => {
        if (!confirm(`إزالة ${label} من قائمة الحسابات؟`)) return;
        await deleteDoc(doc(db, 'users', d.id));
        await renderUsers();
      };
      box.appendChild(row);
    });
  }

  function renderRequests(snap) {
    const box = $('access-request-list');
    if (!box) return;
    const pending = snap.docs.filter((d) => (d.data()?.status || 'pending') === 'pending');
    box.innerHTML = '';
    if (!pending.length) {
      box.textContent = 'لا توجد طلبات انضمام معلقة حاليًا.';
      return;
    }
    pending.forEach((reqDoc) => {
      const data = reqDoc.data() || {};
      const email = normEmail(data.email || reqDoc.id);
      const name = String(data.name || '').trim();
      const label = name ? `${name} (${email})` : email;
      const row = document.createElement('div');
      row.className = 'permission-row';
      row.innerHTML = `
        <div><strong>${esc(label)}</strong></div>
        <div class="actions">
          <select data-role>
            <option value="editor">محرر (Editor)</option>
            <option value="admin">أدمن كامل (Admin)</option>
          </select>
          <button type="button" data-accept>قبول</button>
          <button type="button" data-deny>رفض</button>
        </div>
      `;
      row.querySelector('[data-accept]').onclick = async () => {
        const chosenRole = row.querySelector('[data-role]').value === 'admin' ? 'admin' : 'editor';
        await setDoc(doc(db, 'email_roles', email), { email, name: name || null, role: chosenRole, updatedAt: Date.now() });
        let resetSent = false;
        try {
          await sendPasswordResetEmail(auth, email);
          resetSent = true;
        } catch (_) {}
        await updateDoc(doc(db, 'access_requests', reqDoc.id), {
          status: 'approved',
          role: chosenRole,
          resetEmailSent: resetSent,
          reviewedBy: normEmail(currentUser.email || ''),
          reviewedAt: Date.now()
        });
        await renderEmailRoles();
        onNotice(resetSent
          ? `تم قبول ${label} وإرسال رابط تعيين الباسورد.`
          : `تم قبول ${label}؛ تأكد من وجود الحساب في Auth أو اضغط تغيير الباسورد.`);
      };
      row.querySelector('[data-deny]').onclick = async () => {
        await updateDoc(doc(db, 'access_requests', reqDoc.id), {
          status: 'rejected',
          reviewedBy: normEmail(currentUser.email || ''),
          reviewedAt: Date.now()
        });
      };
      box.appendChild(row);
    });
  }

  const form = $('role-assign-form');
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const email = normEmail($('role-email-input')?.value);
      const role = $('role-select')?.value === 'admin' ? 'admin' : 'editor';
      if (!validEmail(email) || email === normEmail(ADMIN_EMAIL)) return;
      await setDoc(doc(db, 'email_roles', email), { email, role, updatedAt: Date.now() });
      $('role-email-input').value = '';
      await renderEmailRoles();
      onNotice(`تم حفظ صلاحية ${roleLabel(role)} للبريد ${email}.`);
    };
  }

  renderUsers();
  const unsubUsers = onSnapshot(collection(db, 'users'), () => renderUsers());
  const unsubRoles = onSnapshot(collection(db, 'email_roles'), () => renderEmailRoles());
  const unsubReqs = onSnapshot(collection(db, 'access_requests'), (snap) => renderRequests(snap));

  return () => {
    unsubUsers();
    unsubRoles();
    unsubReqs();
  };
}
