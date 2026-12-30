// Standalone build: gives the page the same small database interface it uses inside Claude, on top of Firebase.
{
  const c = window.DOUNIA_CONFIG || {}, ready = c.apiKey && c.projectId;
  const app = ready && firebase.initializeApp(c), auth = ready && firebase.auth(), fs = ready && firebase.firestore();
  if (ready) fs.settings({ ignoreUndefinedProperties: true, merge: true });
  // The rules let only the owner read settings, so that read tells an owner from an engineer.
  let owner = false;
  const signedIn = ready ? new Promise(ok => { const off = auth.onAuthStateChanged(async u => { off(); if (u) { SITE.uid = u.uid; owner = await fs.doc('settings/main').get().then(() => true, e => e.code !== 'permission-denied'); } ok(u); }); }) : Promise.resolve(null);
  const CODES = { 'permission-denied': 'invalid_argument', 'unauthenticated': 'invalid_argument', 'resource-exhausted': 'quota_exceeded' };
  const fail = e => ({ code: CODES[e.code] || 'unavailable', message: e.message });
  // Firestore keeps a write waiting forever while offline. Report it after 12 s; saving again uses the same id, so nothing doubles.
  const done = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'unavailable' }), 12000))]).catch(e => { throw fail(e); });
  const doc = r => ({
    get: () => done(r.get()),
    set: d => done(r.set(d)),
    update: d => done(r.set(d, { merge: true })),   // nested fields merge; Firestore's own update() would replace them
    delete: () => done(r.delete()),
    onSnapshot: (f, bad) => r.onSnapshot(f, e => bad?.(fail(e)))
  });
  const db = { collection: n => { const q = fs.collection(n); return { doc: id => doc(q.doc(id)), onSnapshot: (f, bad) => q.onSnapshot({ includeMetadataChanges: true }, f, e => bad?.(fail(e))) }; } };
  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
  const ERR = { 'auth/network-request-failed': 'تعذّر الاتصال. تحقق من الإنترنت.', 'auth/email-already-in-use': 'هذا البريد له حساب. ارجع واختر «عندي حساب».', 'auth/weak-password': 'كلمة السر ضعيفة.', 'auth/invalid-email': 'البريد غير صحيح.', 'auth/operation-not-allowed': 'إنشاء الحسابات متوقف الآن. اتصل بصاحب الموقع.', 'auth/admin-restricted-operation': 'إنشاء الحسابات متوقف الآن. اتصل بصاحب الموقع.', 'auth/too-many-requests': 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.' };
  window.claude = { use: async n => { const u = await signedIn; return !ready ? null : n === 'db' ? db : n === 'user' ? { canEdit: async () => !!u && owner } : n === 'downloads' ? downloads : null; } };
  const kept = () => { try { return localStorage.getItem('role') === 'acc' ? 'acc' : 'eng'; } catch { return 'eng'; } };
  window.SITE = {
    eng: !!c.engineers, other: c.other || '', signOut: () => auth.signOut().then(() => location.reload()),
    join: (name = auth.currentUser.displayName || auth.currentUser.email, phone = '', role = kept()) => done(fs.doc('members/' + auth.currentUser.uid).set({ name, phone, role, email: auth.currentUser.email, ok: false, projs: [], at: Date.now() })),
    signUp: async (name, phone, m, p, role) => { try { localStorage.setItem('role', role); } catch {} try { await auth.createUserWithEmailAndPassword(m, p); await auth.currentUser.updateProfile({ displayName: name }).catch(() => {}); } catch (e) { return ERR[e.code] || 'لم يُنشأ الحساب. تحقق من البريد وكلمة السر.'; } await SITE.join(name, phone, role).catch(() => {}); return ''; },   // a failed join is repeated when the page opens
    signIn: (m, p) => auth.signInWithEmailAndPassword(m, p).then(() => '', e => ERR[e.code] || 'البريد أو كلمة السر غير صحيحة.') };

  addEventListener('DOMContentLoaded', () => {
    const $ = i => document.getElementById(i);
    if (!ready) { $('signin').innerHTML = '<h2>الموقع لم يُربط بعد</h2><p>افتح الملف config.js وضع فيه معلومات مشروعك من Firebase، ثم ارفع المجلد من جديد.</p>'; return; }
    $('login').querySelector('p').textContent = SITE.eng ? 'للمهندسين والمحاسب. ادخل ببريدك وكلمة سرك.' : 'صاحب الموقع يدخل ببريده الإلكتروني، والمشاهد باسم المستخدم.';
    $('login').querySelector('label').firstChild.data = SITE.eng ? 'البريد الإلكتروني' : 'اسم المستخدم أو البريد';
    if (SITE.eng) { const h = document.querySelector('header h1'); h.style.direction = 'rtl'; h.textContent = 'ورشات Dounia Alomran'; }
    const forgot = Object.assign(document.createElement('button'), { type: 'button', className: 'link', textContent: 'نسيت كلمة السر' });
    forgot.onclick = async () => { const m = $('lu').value.trim(); if (!m.includes('@')) { $('lerr').textContent = 'اكتب بريدك أولًا.'; return; } try { await auth.sendPasswordResetEmail(m); } catch {} $('lerr').textContent = 'إن كان البريد صحيحًا فستصلك رسالة لتغيير كلمة السر.'; };
    $('login').append(forgot);
    const out = Object.assign(document.createElement('button'), { textContent: 'خروج من الحساب' });
    out.onclick = SITE.signOut;
    document.querySelector('#v-people .between').append(out); $('eout').onclick = out.onclick;
  });
}
