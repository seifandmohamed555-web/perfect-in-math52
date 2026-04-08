/**
 * admin.js — Complete Admin Logic (Firebase-powered)
 */
import PimDB from './db.js';

// Security Check
PimDB.Auth.requireRole(['admin', 'assistant']);
const session = PimDB.Auth.getSession();

// Global State
// Global State
let students = [];
let lessons = [];
let homeworks = [];
let exams = [];
let assistants = [];
let settings = {};
let currentFilter = 'all';
let currentLesFilter = 'all';

// Setup Logout and Mobile Menu early
const btnLogout = document.getElementById('btnLogout');
if (btnLogout) {
  btnLogout.addEventListener('click', () => {
    window.logout();
  });
}





// Question Builders State
let hwQuestions = [];
let exQuestions = [];

/* ── Helpers ── */
const toJSDate = (d) => {
  if (!d) return null;
  if (d.toDate && typeof d.toDate === 'function') return d.toDate(); // Firebase Timestamp
  return new Date(d); // String or Date
};
const fmtDate = (iso) => {
  const d = toJSDate(iso);
  return !d ? '—' : d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' });
};
const fmtDateTime = (iso) => {
  const d = toJSDate(iso);
  return !d ? '—' : d.toLocaleString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const stageAr = (s) => ({ primary: 'ابتدائي', preparatory: 'إعدادي', secondary: 'ثانوي' }[s] || s);
const statusLabel = (s) => ({ pending: '⏳ قيد المراجعة', approved: '✅ مقبول', rejected: '❌ مرفوض' }[s] || s);
const getInitials = (n) => (n || '').split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase();

const gradesMap = {
  primary: ['الصف الأول الابتدائي', 'الصف الثاني الابتدائي', 'الصف الثالث الابتدائي', 'الصف الرابع الابتدائي', 'الصف الخامس الابتدائي', 'الصف السادس الابتدائي'],
  preparatory: ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي'],
  secondary: ['الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي']
};

/* ── UI Core ── */
async function init() {
  try {
    const nameEl = document.getElementById('adminName');
    if (nameEl) nameEl.textContent = session.name;

    // ── Role-based UI restrictions ──
    if (session.role === 'assistant') {
      // Hide Settings and Assistants tabs for assistants
      ['tabSettingsBtn', 'tabAssistantsBtn'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      ['panelSettings', 'panelAssistants'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
    }

    settings = await PimDB.Settings.get();
    startRealTimeSync();

    lessons = await PimDB.Lessons.getAll();
    homeworks = await PimDB.Homework.getAll();
    exams = await PimDB.Exams.getAll();
    assistants = session.role === 'admin' ? await PimDB.Assistants.getAll() : [];

    updateStats();
    renderLessons();
    renderHomework();
    renderExams();
    if (session.role === 'admin') renderAssistants();

    switchTab('students');
  } catch (e) {
    console.error("Init Error:", e);
  }
}


async function startRealTimeSync() {
  // Use Supabase Realtime instead of Firebase
  supabase.channel('student_changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, (payload) => {
      console.log('Realtime Update:', payload);
      refreshData(); // Refresh UI when students change
    })
    .subscribe();

  // Initial load
  await refreshData();
}


async function refreshData() {
  try {
    students = await PimDB.Students.getAll();
    lessons = await PimDB.Lessons.getAll();
    homeworks = await PimDB.Homework.getAll();
    exams = await PimDB.Exams.getAll();
    assistants = session.role === 'admin' ? await PimDB.Assistants.getAll() : [];

    updateStats();
    renderStudents();
    renderLessons();
    renderHomework();
    renderExams();
    if (session.role === 'admin') renderAssistants();
  } catch (e) {
    console.error("RefreshData Error:", e);
  }
}






function updateStats() {
  const sc = {
    total: students.length,
    pending: students.filter(s => s.status === 'pending').length,
    approved: students.filter(s => s.status === 'approved').length,
    rejected: students.filter(s => s.status === 'rejected').length
  };

  ['Total', 'Pending', 'Approved', 'Rejected'].forEach(k => {
    const el = document.getElementById('stat' + k);
    if (el) el.textContent = sc[k.toLowerCase()];
  });

  if (document.getElementById('statLessons')) document.getElementById('statLessons').textContent = lessons.length;
  if (document.getElementById('tabSC')) document.getElementById('tabSC').textContent = sc.total;
  if (document.getElementById('tabLC')) document.getElementById('tabLC').textContent = lessons.length;
  if (document.getElementById('tabHC')) document.getElementById('tabHC').textContent = homeworks.length;
  if (document.getElementById('tabEC')) document.getElementById('tabEC').textContent = exams.length;

  if (session.role === 'admin') {
    if (document.getElementById('tabAstC')) document.getElementById('tabAstC').textContent = assistants.length;
    if (document.getElementById('tabAstC')) document.getElementById('tabAstC').style.display = 'inline-flex';
  } else {
    if (document.getElementById('tabAstC')) document.getElementById('tabAstC').style.display = 'none';
  }
}


/* ── Navigation ── */
window.switchTab = function (tab) {
  // Security: Prevent assistant from switching to admin-only tabs
  if (session.role === 'assistant' && (tab === 'settings' || tab === 'assistants')) {
    return;
  }

  ['students', 'lessons', 'homework', 'exams', 'settings', 'assistants'].forEach(t => {
    const panel = document.getElementById('panel' + t.charAt(0).toUpperCase() + t.slice(1));
    const btn = document.getElementById('tab' + t.charAt(0).toUpperCase() + t.slice(1) + 'Btn');
    if (panel) panel.classList.toggle('active', t === tab);
    if (btn) btn.classList.toggle('active', t === tab);
  });

  if (tab === 'settings') {
    document.getElementById('setInstaPayId').value = settings.instaPayId || '';
    document.getElementById('setWhatsappNum').value = settings.whatsappContact || '';
  }
}


/* ── Toast & Modal ── */
let toastTimer;
window.showToast = function (msg, type = 'info') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}

let modalCb = null;
window.openModal = function (icon, title, msg, confirmText, color, cb) {
  const bg = document.getElementById('modalBg');
  if (!bg) return;
  document.getElementById('modalIcon').textContent = icon;
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalMsg').textContent = msg;
  const b = document.getElementById('modalConfirm');
  b.textContent = confirmText;
  b.style.background = color;
  b.style.color = (color && color.includes('43e6')) ? '#0d0d1a' : '#fff';
  modalCb = cb;
  bg.classList.add('show');
}

// Attach modal events once
document.getElementById('modalConfirm').addEventListener('click', () => {
  document.getElementById('modalBg').classList.remove('show');
  if (modalCb) { modalCb(); modalCb = null; }
});
document.getElementById('modalCancel').addEventListener('click', () => {
  document.getElementById('modalBg').classList.remove('show');
  modalCb = null;
});


/* ── Students ── */
window.setFilter = function (f) {
  currentFilter = f;
  document.querySelectorAll('[data-sf]').forEach(b => b.className = 'ftab' + (b.dataset.sf === f ? ' active-' + f : ''));
  renderStudents();
}

window.renderStudents = function () {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  let list = students;
  if (currentFilter !== 'all') list = list.filter(s => s.status === currentFilter);
  if (q) list = list.filter(s => (s.fullName + s.email + (s.phone || '')).toLowerCase().includes(q));

  list.sort((a, b) => {
    const order = { pending: 0, approved: 1, rejected: 2 };
    const dateA = toJSDate(a.registeredAt) || 0;
    const dateB = toJSDate(b.registeredAt) || 0;
    return (order[a.status] - order[b.status]) || (dateB - dateA);
  });


  const grid = document.getElementById('studentsGrid'), empty = document.getElementById('emptyStudents');
  if (!list.length) { grid.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';

  grid.innerHTML = list.map((s, i) => {
    const av = s.photo ? `<img src="${s.photo}" alt=""/>` : `${getInitials(s.fullName)}`;
    const isPending = s.status === 'pending', isApproved = s.status === 'approved';

    return `<div class="student-card card-${s.status}" style="animation-delay:${i * .05}s">
      <div class="sc-header">
        <div class="sc-avatar">${av}</div>
        <div class="sc-info">
          <div class="sc-name">${s.fullName}</div>
          <div class="sc-email" style="font-size:.65rem;opacity:.8">${s.email}</div>
          <div class="sc-grade">🎓 ${s.grade || 'غير محدد'} · ${stageAr(s.stage || '')}</div>
        </div>
        <span class="sc-status ${s.status}">${statusLabel(s.status)}</span>
      </div>
      <div class="sc-body">
        <div class="sc-row"><span class="sc-lbl">📱 الطالب</span><span class="sc-val">${s.phone || '—'}</span></div>
        <div class="sc-row"><span class="sc-lbl">👨‍👩‍👦 ولي الأمر</span><span class="sc-val">${s.guardianPhone || '—'}</span></div>
        <div class="sc-row"><span class="sc-lbl">🔑 كلمة السر</span><span class="sc-val" style="font-family:monospace;background:rgba(255,255,255,.05);padding:2px 8px;border-radius:5px">${s.password || '—'}</span></div>
        <div class="sc-divider"></div>
        <div class="sc-row"><span class="sc-lbl">📅 تاريخ التسجيل</span><span class="sc-val">${fmtDateTime(s.registeredAt)}</span></div>
        <div class="sc-row" style="background:rgba(255,184,0,.1);padding:10px 14px;border-radius:12px;margin-top:12px;border:1.5px solid rgba(255,184,0,.2)">
          <span class="sc-lbl" style="color:var(--gold);font-weight:900;font-size:.75rem">💰 الرصيد الحالي</span>
          <span class="sc-val" style="color:var(--gold);font-weight:900;font-size:1.1rem">${s.balance || 0} EGP</span>
        </div>
      </div>
      <div class="sc-actions" style="margin-top:15px;gap:8px">
        ${isApproved ? `<button class="btn-approve" onclick="topUp('${s.id}')" style="background:linear-gradient(135deg,var(--gold),#ff8a00);color:#0d0d1a;font-weight:900">💳 شحن</button>` : ''}
        ${isPending ? `<button class="btn-approve" onclick="approveStudent('${s.id}')" style="flex:2">✅ قبول</button><button class="btn-reject" onclick="rejectStudent('${s.id}')" style="flex:1.5">❌ رفض</button>` : isApproved ? `<button class="btn-reject" style="flex:2" onclick="rejectStudent('${s.id}')">إلغاء القبول 🔄</button>` : `<button class="btn-approve" style="flex:2" onclick="approveStudent('${s.id}')">قبول مجدداً 🔄</button>`}
        <button class="btn-del" onclick="deleteStudent('${s.id}')" style="background:rgba(217,50,79,.1);color:var(--error);border-color:rgba(217,50,79,.2)">🗑️</button>
      </div>
    </div>`;
  }).join('');
}

window.approveStudent = function (id) {
  const s = students.find(x => x.id === id);
  if (!s) return;
  openModal('✅', 'قبول الطالب', `هل تريد قبول ${s.fullName}؟`, 'قبول', 'linear-gradient(135deg,#2db87a,#43e6a0)', async () => {
    await PimDB.Students.approve(id);
    showToast('✅ تم قبول ' + s.fullName, 'success');
    await refreshData();
  });
}

window.rejectStudent = function (id) {
  const s = students.find(x => x.id === id);
  if (!s) return;
  openModal('❌', 'رفض الطالب', `هل تريد رفض ${s.fullName}؟`, 'رفض', 'linear-gradient(135deg,#d9324f,#ff5e7e)', async () => {
    await PimDB.Students.reject(id);
    showToast('❌ تم رفض ' + s.fullName, 'error');
    await refreshData();
  });
}

window.deleteStudent = function (id) {
  openModal('🗑️', 'حذف الطالب', 'سيتم الحذف نهائياً ولا يمكن التراجع.', 'حذف', 'linear-gradient(135deg,#555,#888)', async () => {
    await PimDB.Students.delete(id);
    showToast('🗑️ تم الحذف بنجاح', 'info');
    await refreshData();
  });
}

window.topUp = function (id) {
  const s = students.find(x => x.id === id); if (!s) return;
  const amt = prompt(`أدخل المبلغ لإضافته لحساب ${s.fullName} (مثال: 50):`, "50");
  if (amt === null) return;
  const n = parseFloat(amt);
  if (isNaN(n)) { showToast('⚠️ يرجى إدخال مبلغ صحيح', 'error'); return; }
  PimDB.Students.updateBalance(id, n).then(() => {
    showToast(`✅ تم شحن ${n} EGP لحساب ${s.fullName}`, 'success');
    refreshData();
  });
}

/* ── Lessons ── */
window.updateGrades = function (val, targetId) {
  const el = document.getElementById(targetId);
  el.disabled = false; el.innerHTML = '<option value="" disabled selected>اختر الصف</option>';
  (gradesMap[val] || []).forEach(g => {
    const o = document.createElement('option'); o.value = g; o.textContent = g;
    el.appendChild(o);
  });
  if (targetId === 'hwGrade') updateHwLessons();
}

window.updateHwLessons = function () {
  const stage = document.getElementById('hwStage').value;
  const grade = document.getElementById('hwGrade').value;
  const el = document.getElementById('hwLessonId');
  if (!el) return;
  if (!stage || !grade) { el.disabled = true; el.innerHTML = '<option value="">اختر الصف أولاً</option>'; return; }
  el.disabled = false;
  const filtered = lessons.filter(l => l.stage === stage && l.grade === grade);
  el.innerHTML = '<option value="">-- اختياري (بدون ربط) --</option>';
  filtered.forEach(l => {
    const o = document.createElement('option'); o.value = l.id; o.textContent = l.title;
    el.appendChild(o);
  });
}

window.onStageChange = function () {
  const stage = document.getElementById('lesStage').value;
  updateGrades(stage, 'lesGrade');
}


// Sync events
document.getElementById('lesStage').onchange = e => updateGrades(e.target.value, 'lesGrade');
document.getElementById('hwStage').onchange = e => updateGrades(e.target.value, 'hwGrade');
document.getElementById('exStage').onchange = e => updateGrades(e.target.value, 'exGrade');
document.getElementById('hwGrade').onchange = () => updateHwLessons();

let uploadedFile = null;
let uploadedVideoFile = null;

window.handleFileSelect = function (input) {
  const f = input.files[0];
  if (f) {
    if (f.size > 5 * 1024 * 1024) { alert('⚠️ الملف كبير جداً (الحد 5MB)'); return; }
    uploadedFile = f;
    const nameEl = document.getElementById('fileZoneName');
    if (nameEl) { nameEl.style.display = 'block'; nameEl.textContent = `✅ ${f.name}`; }
  }
}
window.handleFileDrop = function (e) {
  e.preventDefault();
  const zone = document.getElementById('fileZone');
  if (zone) zone.classList.remove('drag');
  const f = e.dataTransfer.files[0];
  if (f) {
    const input = document.getElementById('lesFile');
    if (input) {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.files = dt.files;
      window.handleFileSelect(input);
    }
  }
}

window.handleVideoSelect = function (input) {
  const f = input.files[0];
  if (f) {
    uploadedVideoFile = f;
    const nameEl = document.getElementById('videoZoneName');
    if (nameEl) { nameEl.style.display = 'block'; nameEl.textContent = `✅ ${f.name}`; }
  }
}
window.handleVideoDrop = function (e) {
  e.preventDefault();
  const zone = document.getElementById('videoZone');
  if (zone) zone.classList.remove('drag');
  const f = e.dataTransfer.files[0];
  if (f) {
    const input = document.getElementById('lesVideo');
    if (input) {
      const dt = new DataTransfer();
      dt.items.add(f);
      input.files = dt.files;
      window.handleVideoSelect(input);
    }
  }
}


window.addLesson = async function () {
  const title = document.getElementById('lesTitle').value.trim();
  const stage = document.getElementById('lesStage').value;
  const grade = document.getElementById('lesGrade').value;
  const externalVideoUrl = document.getElementById('lesVideoUrl').value.trim();

  if (!title || !stage || !grade) { alert('يرجى ملء الحقول الأساسية (العنوان، المرحلة، الصف)'); return; }

  const btn = document.getElementById('btnAddLesson');
  btn.textContent = '⏳ جاري الحفظ...'; btn.disabled = true;

  try {
    let finalVideoUrl = externalVideoUrl;
    let storagePath = null;

    // If no external URL, try uploading the local file
    if (!finalVideoUrl && uploadedVideoFile) {
      const vp = document.getElementById('videoProgress');
      const vpb = document.getElementById('videoProgressBar');
      const vpp = document.getElementById('videoProgressPct');
      if (vp) vp.style.display = 'block';
      btn.textContent = '⏳ جاري رفع الفيديو...';
      const up = await PimDB.VideoDB.save(`vid_${Date.now()}`, uploadedVideoFile);
      finalVideoUrl = up.downloadURL;
      storagePath = up.path;
      if (vp) vp.style.display = 'none';
    }


    let fileUrl = null;
    let fileName = null;
    let fileType = null;

    if (uploadedFile) {
      btn.textContent = '⏳ جاري رفع الملف الملحق...';
      const upFile = await PimDB.VideoDB.save(`file_${Date.now()}`, uploadedFile);
      fileUrl = upFile.downloadURL;
      fileName = uploadedFile.name;
      fileType = uploadedFile.type;
    }

    const res = await PimDB.Lessons.add({
      title, stage, grade,
      videoUrl: finalVideoUrl,
      storageVideoPath: storagePath,
      description: document.getElementById('lesDesc').value,
      maxViews: document.getElementById('lesMaxViews').value,
      activeDays: document.getElementById('lesActiveDays').value || 30,
      price: document.getElementById('lesPrice').value || 0,
      order: document.getElementById('lesOrder').value || 0,
      fileUrl, fileName, fileType
    });

    if (!res.success) throw new Error(res.message);


    showToast('✅ تم إضافة الدرس بنجاح', 'success');
    document.getElementById('lessonForm').reset();
    uploadedFile = null;
    uploadedVideoFile = null;
    const vzn = document.getElementById('videoZoneName'); if (vzn) vzn.textContent = '';
    const fzn = document.getElementById('fileZoneName'); if (fzn) fzn.textContent = '';

    await refreshData();

  } catch (e) {
    console.error(e);
    alert('❌ خطأ: ' + e.message);
  } finally {
    btn.textContent = '➕ رفع الدرس على المنصة'; btn.disabled = false;
  }
}

window.setLesFilter = function (f) {
  currentLesFilter = f;
  document.querySelectorAll('[data-lf]').forEach(b => b.className = 'ftab' + (b.dataset.lf === f ? ' active-' + f : ''));
  window.renderLessons();
}

window.renderLessons = function () {
  const q = document.getElementById('lesSearch').value.trim().toLowerCase();
  let list = lessons;
  if (currentLesFilter !== 'all') list = list.filter(l => l.stage === currentLesFilter);
  if (q) list = list.filter(l => (l.title + l.grade).toLowerCase().includes(q));

  list.sort((a, b) => a.stage.localeCompare(b.stage, 'ar') || (a.order || 0) - (b.order || 0));

  const container = document.getElementById('lessonsList'), empty = document.getElementById('emptyLessons');
  if (!list.length) { container.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';

  container.innerHTML = list.map((l, i) => `
    <div class="lesson-row" style="animation-delay:${i * .04}s">
      <div class="les-num">${l.order || i + 1}</div>
      <div class="les-info">
        <div class="les-title">${l.title}</div>
        <div class="les-meta">
          <span>${l.videoUrl ? '🎬 فيديو' : ''}</span>
          <span>💰 ${l.price} EGP</span>
          <span>👁️ الحد: ${l.maxViews || '∞'}</span>
        </div>
      </div>
      <span class="les-grade-badge">${l.grade}</span>
      <button class="btn-del-les" onclick="deleteLesson('${l.id}')">🗑️</button>
    </div>
  `).join('');
}

window.deleteLesson = function (id) {
  openModal('🗑️', 'حذف الدرس', 'هل تريد حذف هذا الدرس؟', 'حذف', 'var(--error)', async () => {
    await PimDB.Lessons.delete(id);
    showToast('🗑️ تم حذف الدرس', 'info');
    await refreshData();
  });
}

/* ── Homework ── */
window.addQuestion = function (type) {
  hwQuestions.push({ id: Date.now(), type, text: '', options: type === 'multiple' ? ['', '', '', ''] : null, correct: 0, image: null });
  renderQuestionBuilder();
}

window.removeQuestion = function (id) {
  hwQuestions = hwQuestions.filter(q => q.id !== id);
  renderQuestionBuilder();
}

window.triggerQImage = function (idx) {
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*';
  input.onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { hwQuestions[idx].image = reader.result; renderQuestionBuilder(); };
    reader.readAsDataURL(file);
  };
  input.click();
}

function renderQuestionBuilder() {
  const container = document.getElementById('questionsContainer');
  if (!hwQuestions.length) {
    container.innerHTML = `<div style="text-align:center;padding:20px;color:var(--text-muted)">لا توجد أسئلة مضافة بعد</div>`;
    return;
  }
  container.innerHTML = hwQuestions.map((q, idx) => `
    <div class="q-item">
      <div class="q-header">
        <span>#${idx + 1} (${q.type === 'multiple' ? 'اختياري' : 'مقالي'})</span>
        <button onclick="removeQuestion(${q.id})">🗑️</button>
      </div>
      <textarea oninput="hwQuestions[${idx}].text=this.value" placeholder="نص السؤال">${q.text}</textarea>
      ${q.type === 'multiple' ? q.options.map((opt, oIdx) => `
        <div class="opt-item">
          <input type="radio" name="q_${q.id}" ${q.correct === oIdx ? 'checked' : ''} onchange="hwQuestions[${idx}].correct=${oIdx}"/>
          <input type="text" value="${opt}" oninput="hwQuestions[${idx}].options[${oIdx}]=this.value" placeholder="خيار ${oIdx + 1}"/>
        </div>
      `).join('') : ''}
    </div>
  `).join('');
}

window.addHomework = async function () {
  const title = document.getElementById('hwTitle').value.trim();
  const stage = document.getElementById('hwStage').value;
  const grade = document.getElementById('hwGrade').value;
  if (!title || !hwQuestions.length) { alert('أدخل العنوان والأسئلة'); return; }

  await PimDB.Homework.add({
    title, stage, grade,
    description: document.getElementById('hwDesc').value,
    activeDays: document.getElementById('hwActiveDays').value,
    lessonId: document.getElementById('hwLessonId').value || null,
    questions: hwQuestions
  });

  showToast('✅ تم إضافة الواجب', 'success');
  hwQuestions = [];
  renderQuestionBuilder();
  await refreshData();
}

window.renderHomework = function () {
  const container = document.getElementById('homeworkList'), empty = document.getElementById('emptyHomework');
  if (!homeworks.length) { container.innerHTML = ''; if (empty) empty.style.display = 'block'; return; }
  if (empty) empty.style.display = 'none';

  container.innerHTML = homeworks.map(h => `
    <div class="lesson-row">
      <div class="les-info">
        <div class="les-title">${h.title}</div>
        <div class="les-meta"><span>🎓 ${h.grade}</span><span>❓ ${h.questions.length} سؤال</span></div>
      </div>
      <div style="display:flex;gap:8px">
        <button class="btn-del-les" style="background:rgba(67,230,252,.1);color:var(--accent);font-size:.7rem" onclick="viewSubmissions('${h.id}')">👁️ عرض الإجابات</button>
        <button class="btn-del-les" style="background:rgba(67,230,160,.1);color:var(--success);font-size:.7rem" onclick="exportToCSV('${h.id}')">📊 تصدير</button>
        <button class="btn-del-les" onclick="deleteHomework('${h.id}')">🗑️</button>
      </div>
    </div>
  `).join('');
}


/* ── Exams ── */
window.addExQuestion = function (type) {
  exQuestions.push({ id: Date.now(), type, text: '', options: type === 'multiple' ? ['', '', '', ''] : null, correct: 0, image: null });
  renderExQuestions();
}

function renderExQuestions() {
  const container = document.getElementById('exQuestionsContainer');
  container.innerHTML = exQuestions.map((q, idx) => `
    <div class="q-item">
      <span>#${idx + 1}</span>
      <textarea oninput="exQuestions[${idx}].text=this.value">${q.text}</textarea>
      <button onclick="exQuestions.splice(${idx},1); renderExQuestions()">🗑️</button>
    </div>
  `).join('');
}

window.addExam = async function () {
  const title = document.getElementById('exTitle').value.trim();
  if (!title || !exQuestions.length) return;

  await PimDB.Exams.add({
    title,
    stage: document.getElementById('exStage').value,
    grade: document.getElementById('exGrade').value,
    durationMins: document.getElementById('exDuration').value,
    activeHours: document.getElementById('exActiveHours').value,
    questions: exQuestions
  });

  showToast('✅ تم نشر الاختبار', 'success');
  exQuestions = [];
  renderExQuestions();
  await refreshData();
}

window.deleteHomework = function (id) {
  openModal('🗑️', 'حذف الواجب', 'هل تريد حذف هذا الواجب؟', 'حذف', 'var(--error)', async () => {
    await PimDB.Homework.delete(id);
    showToast('🗑️ تم حذف الواجب', 'info');
    await refreshData();
  });
}

window.deleteExam = function (id) {
  openModal('🗑️', 'حذف الاختبار', 'هل تريد حذف هذا الاختبار؟', 'حذف', 'var(--error)', async () => {
    await PimDB.Exams.delete(id);
    showToast('🗑️ تم حذف الاختبار', 'info');
    await refreshData();
  });
}

window.deleteAssistant = function (id) {
  openModal('🗑️', 'حذف المساعد', 'هل تريد حذف هذا المساعد؟', 'حذف', 'var(--error)', async () => {
    await PimDB.Assistants.delete(id);
    showToast('🗑️ تم حذف المساعد', 'info');
    await refreshData();
  });
}

window.viewSubmissions = async function (hwId) {
  const subs = await PimDB.Submissions.getByHomework(hwId);
  const hw = homeworks.find(x => x.id === hwId);
  const container = document.getElementById('subContainer');
  document.getElementById('subModalTitle').textContent = `إجابات واجب: ${hw.title}`;

  if (!subs.length) {
    container.innerHTML = '<div style="padding:20px;text-align:center">📭 لم يقم أحد بتسليم الواجب بعد</div>';
  } else {
    container.innerHTML = subs.map(s => {
      const student = students.find(x => x.id === s.studentId);
      return `
        <div style="background:rgba(255,255,255,.03);padding:15px;border-radius:12px;margin-bottom:10px;border:1px solid var(--border)">
          <div style="font-weight:900;color:var(--primary-light);margin-bottom:10px">👤 ${student ? student.fullName : 'طالب مجهول'}</div>
          ${s.answers.map(ans => `<div style="font-size:.85rem;margin-bottom:5px">س${ans.qIndex + 1}: ${ans.answer}</div>`).join('')}
        </div>
      `;
    }).join('');
  }
  document.getElementById('subModal').classList.add('show');
}


window.renderExams = function () {
  const container = document.getElementById('examsList');
  container.innerHTML = exams.map(e => `
    <div class="lesson-row">
       <div class="les-title">${e.title}</div>
       <button class="btn-del-les" onclick="deleteExam('${e.id}')">🗑️</button>
    </div>
  `).join('');
}

/* ── Assistants ── */
window.addAssistant = async function () {
  const name = document.getElementById('astName').value;
  const email = document.getElementById('astEmail').value;
  const password = document.getElementById('astPassword').value;

  const res = await PimDB.Assistants.add({ name, email, password });
  if (res.success) {
    showToast('✅ تم إضافة المساعد', 'success');
    await refreshData();
  } else {
    alert(res.message);
  }
}

window.renderAssistants = function () {
  const container = document.getElementById('assistantsList');
  container.innerHTML = assistants.map(a => `
     <div class="lesson-row">
        <div>${a.name} (${a.email})</div>
        <button class="btn-del-les" onclick="deleteAssistant('${a.id}')">🗑️</button>
     </div>
  `).join('');
}

window.exportToCSV = async function (hwId) {

  const hw = homeworks.find(x => x.id === hwId);
  if (!hw) return;
  const subs = await PimDB.Submissions.getByHomework(hwId);
  if (!subs.length) return showToast('⚠️ لا توجد إجابات لتصديرها', 'error');

  let csv = 'اسم الطالب,رقم تليفون الطالب,رقم تليفون ولي الأمر,تاريخ التسليم,إجمالي الأسئلة,الإجابات الصحيحة,النتيجة\n';
  subs.forEach(s => {
    const student = students.find(x => x.id === s.studentId);
    if (!student) return;

    let correctCount = 0;
    s.answers.forEach(ans => {
      const q = hw.questions[ans.qIndex];
      if (!q) return;
      const isCorrect = (q.type === 'multiple') ? (ans.answer == q.correct) : (ans.grade === 'correct');
      if (isCorrect) correctCount++;
    });

    const total = hw.questions.length;
    csv += `"${student.fullName}","${student.phone || ''}","${student.guardianPhone || ''}","${fmtDateTime(s.submittedAt)}","${total}","${correctCount}","${correctCount} من ${total}"\n`;
  });

  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `نتائج_واجب_${hw.title}.csv`);
  link.click();
}

window.logout = function () {
  openModal('🚪', 'تسجيل الخروج', 'هل تريد تسجيل الخروج؟', 'خروج', 'var(--error)', () => {
    PimDB.Auth.logout();
    window.location.href = 'index.html';
  });
}


/* ── Settings ── */
window.saveSettings = async function () {
  const instaPayId = document.getElementById('setInstaPayId').value;
  const whatsappContact = document.getElementById('setWhatsappNum').value;
  await PimDB.Settings.set({ instaPayId, whatsappContact });
  showToast('✅ تم حفظ الإعدادات', 'success');
  settings = await PimDB.Settings.get();
}

// Init everything
init().catch(console.error);


