import PimDB from './db.js';

PimDB.Auth.requireRole('student');
/* ── 1. Early Setup ── */
const btnLogout = document.getElementById('btnLogout');
if (btnLogout) {
  btnLogout.addEventListener('click', () => {
    PimDB.Auth.logout();
    window.location.href = 'index.html';
  });
}

const session = PimDB.Auth.getSession();
const SID = session.id;

// Safe UI Init
const updateEl = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
updateEl('studentName', session.firstName || session.name);
updateEl('gradeLabel', session.grade || '—');
updateEl('heroTitle', `أهلاً ${session.firstName || ''} 👋`);
updateEl('heroGrade', (session.grade || '') + (session.stage ? ' – ' + stageAr(session.stage) : ''));

function stageAr(s) { return { primary: 'المرحلة الابتدائية', preparatory: 'المرحلة الإعدادية', secondary: 'المرحلة الثانوية' }[s] || ''; }

function fmtDate(iso) { if (!iso) return '—'; return new Date(iso).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' }); }
function daysLeft(expiresAt) { if (!expiresAt) return null; const diff = new Date(expiresAt) - Date.now(); return Math.ceil(diff / (1000 * 60 * 60 * 24)); }

async function buildAccessMeta(lesson) {
  const rec = await PimDB.Views.get(SID, lesson.id);
  const maxV = parseInt(lesson.maxViews) || 0;
  const used = rec.count || 0;
  const dl = daysLeft(lesson.expiresAt);
  const expired = PimDB.Lessons.isExpired(lesson);
  const check = await PimDB.Views.canView(SID, lesson);
  let viewBadge, expiryBadge, cardClass = '', lockedMsg = '';

  if (maxV === 0) {
    viewBadge = `<span class="abadge unlim">👁️ مشاهدة غير محدودة</span>`;
  } else {
    const remain = maxV - used;
    if (remain <= 0) {
      viewBadge = `<span class="abadge views-done">🔒 استُنفد الحد (${maxV}/${maxV})</span>`;
      cardClass = 'locked'; lockedMsg = `لقد استنفدت الحد الأقصى للمشاهدة (${maxV} مرات)`;
    } else if (remain === 1) {
      viewBadge = `<span class="abadge views-warn">⚠️ متبقي مشاهدة واحدة</span>`;
    } else {
      viewBadge = `<span class="abadge views-ok">👁️ متبقي ${remain} من ${maxV}</span>`;
    }
  }

  if (!lesson.expiresAt) {
    expiryBadge = `<span class="abadge no-expiry">📅 لا تاريخ انتهاء</span>`;
  } else if (expired) {
    expiryBadge = `<span class="abadge expiry-done">❌ انتهت الصلاحية</span>`;
    cardClass = 'expired'; lockedMsg = 'انتهت مدة هذا الدرس ولم يعد متاحاً';
  } else if (dl <= 3) {
    expiryBadge = `<span class="abadge expiry-soon">⏳ ينتهي خلال ${dl} أيام</span>`;
  } else {
    expiryBadge = `<span class="abadge expiry-ok">📅 ينتهي ${fmtDate(lesson.expiresAt)}</span>`;
  }
  return { viewBadge, expiryBadge, cardClass, lockedMsg, allowed: check.allowed, type: check.type, used, maxV, dl, expired };
}

async function updateBalanceUI() {
  const s = await PimDB.Students.getById(SID);
  if (s && document.getElementById('studentBalance')) {
    document.getElementById('studentBalance').textContent = s.balance || 0;
  }
}

// Make these global for inline onclick handlers
window.confirmBuy = confirmBuy;
window.openLesson = openLesson;
window.showLockMsg = showLockMsg;
window.closeModal = closeModal;
window.handleHwClick = handleHwClick;
window.closeHwModal = closeHwModal;
window.selectOpt = selectOpt;
window.handleAnsImg = handleAnsImg;
window.submitHomework = submitHomework;
window.openRechargeModal = openRechargeModal;
window.closeRechargeModal = closeRechargeModal;
window.startExam = startExam;
window.selectExOpt = selectExOpt;
window.uploadExEssay = uploadExEssay;
window.submitExam = submitExam;

/* ────── LESSONS ────── */
async function renderLessons() {
  let lessons = await PimDB.Lessons.getByGrade(session.stage, session.grade);
  lessons.sort((a, b) => (a.order || 999) - (b.order || 999));
  const grid = document.getElementById('lessonsGrid');
  if (!lessons.length) {
    grid.innerHTML = `<div class="empty"><div class="empty-icon">📭</div><h3>لا توجد دروس بعد</h3><p>لم يتم إضافة دروس لـ <strong>${session.grade || ''}</strong> حتى الآن.</p></div>`;
    return;
  }
  const cards = await Promise.all(lessons.map(async (l, i) => {
    const hasPurchased = await PimDB.Purchases.hasPurchased(SID, l.id);
    const isFree = !l.price || parseInt(l.price) === 0;
    const canOpen = hasPurchased || isFree;
    const m = await buildAccessMeta(l);
    const hasVideo = !!l.videoUrl;
    const hasPdf = !!l.pdfUrl || (l.fileType === 'application/pdf') || (l.fileUrl && l.fileType === 'application/pdf');
    const contentIcons = [hasVideo ? '▶️' : '', hasPdf ? '📄' : ''].filter(Boolean).join(' ');

    let clickAttr = '';
    if (!canOpen) {
      // Must buy first
      clickAttr = `onclick="confirmBuy('${l.id}', ${l.price || 0})"` ;
    } else if (!m.allowed) {
      // Purchased but locked (views exceeded / expired)
      clickAttr = `onclick="showLockMsg('${l.id}')"` ;
    } else {
      clickAttr = `onclick="openLesson('${l.id}')"` ;
    }

    return `
    <div class="lesson-card ${m.cardClass}" style="animation-delay:${i * .06}s" ${clickAttr}>
      ${!canOpen ? `<div class="price-tag">💰 ${l.price || 0} EGP</div>` : (isFree ? '' : `<div class="price-tag" style="background:rgba(67,230,160,.15);color:var(--success);border-color:rgba(67,230,160,.3)">✅ مشترى</div>`)}
      <div class="lc-header">
        <div class="lesson-num ${m.cardClass === 'locked' ? 'locked-icon' : m.cardClass === 'expired' ? 'expired-icon' : ''}">
          ${m.cardClass === 'locked' ? '🔒' : m.cardClass === 'expired' ? '⌛' : (l.order || i + 1)}
        </div>
        <div class="lc-info">
          <div class="lc-title">${l.title}</div>
          ${l.description ? `<div class="lc-desc">${l.description.length > 90 ? l.description.slice(0, 90) + '...' : l.description}</div>` : ''}
        </div>
      </div>
      <div class="lc-body">
        <div class="access-bar">${m.viewBadge}${m.expiryBadge}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
          ${contentIcons ? `<div style="font-size:.73rem;color:var(--text-muted)">المحتوى: ${contentIcons}</div>` : '<div></div>'}
          ${!canOpen ? `<button class="btn-buy" onclick="event.stopPropagation(); confirmBuy('${l.id}', ${l.price || 0})">💳 شراء الدرس</button>` : (m.allowed ? `<div style="font-size:.72rem;color:var(--primary-light)">🖱️ اضغط لفتح</div>` : '')}
        </div>
      </div>
      <div class="lc-footer"><span>📅 ${fmtDate(l.createdAt)}</span><span>${m.used > 0 ? `مشاهدات: ${m.used}` : 'جديد'}</span></div>
      ${!m.allowed && canOpen ? `<div class="lc-banner ${m.expired ? 'expired' : 'locked'}">${m.expired ? '⌛' : '🔒'} ${m.lockedMsg}</div>` : ''}
      ${!canOpen ? `<div class="lc-banner locked">💳 يتطلب الشراء أولاً</div>` : ''}
    </div>`;
  }));
  grid.innerHTML = cards.join('');
}

async function confirmBuy(id, price) {
  const l = await PimDB.Lessons.getById(id);
  const s = await PimDB.Students.getById(SID);
  if (!l || !s) return;

  const priceNum = parseInt(price) || 0;
  const balance = parseInt(s.balance) || 0;

  // Free lesson — buy immediately without confirmation
  if (priceNum === 0) {
    const res = await PimDB.Purchases.buy(SID, id);
    if (res.success) { await renderLessons(); await updateBalanceUI(); }
    return;
  }

  if (!confirm(`💳 شراء الدرس\n\n"${l.title}"\n\nالسعر: ${priceNum} EGP\nرصيدك الحالي: ${balance} EGP\n\nهل تريد إتمام الشراء؟`)) return;

  const res = await PimDB.Purchases.buy(SID, id);
  if (res.success) {
    alert('✅ تم شراء الدرس بنجاح! اضغط على الدرس لفتحه الآن.');
    await updateBalanceUI();
    await renderLessons();
  } else {
    alert('⚠️ ' + res.message);
  }
}

async function openLesson(id) {
  const lessons = await PimDB.Lessons.getByGrade(session.stage, session.grade);
  const l = lessons.find(x => x.id === id); if (!l) return;
  const check = await PimDB.Views.canView(SID, l);
  if (!check.allowed) { renderLessons(); return; }
  const rec = await PimDB.Views.recordEntry(SID, l.id);
  const maxV = parseInt(l.maxViews) || 0;
  const remaining = maxV > 0 ? maxV - (rec.count || 0) : null;
  const idx = lessons.findIndex(x => x.id === id);

  document.getElementById('modalNum').textContent = l.order || idx + 1;
  document.getElementById('modalTitle').textContent = l.title;
  document.getElementById('modalGrade').textContent = `🎓 ${l.grade}`;
  document.getElementById('modalDesc').textContent = l.description || 'لا يوجد وصف.';

  let viHtml = `<div class="vi-item"><div class="vi-label">مشاهدات</div><div class="vi-val">${rec.count || 0}</div></div>`;
  if (maxV > 0) {
    viHtml += `<div class="vi-item"><div class="vi-label">الحد</div><div class="vi-val">${maxV}</div></div>`;
    viHtml += `<div class="vi-item"><div class="vi-label">متبقي</div><div class="vi-val" style="color:${remaining === 0 ? 'var(--error)' : 'var(--success)'}">${remaining}</div></div>`;
  }
  if (l.expiresAt) viHtml += `<div class="vi-item"><div class="vi-label">تنتهي</div><div class="vi-val">${fmtDate(l.expiresAt)}</div></div>`;
  document.getElementById('viewInfoBox').innerHTML = viHtml;

  const inlineEl = document.getElementById('modalInlineContent');
  inlineEl.innerHTML = '<div style="text-align:center;padding:20px;color:var(--text-muted)">جاري التحميل...</div>';
  document.getElementById('lessonModal').classList.add('show');

  if (l.videoUrl) {
    const ytMatch = l.videoUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([A-Za-z0-9_-]{11})/);
    if (ytMatch) {
      inlineEl.innerHTML = `<div class="lmodal-video-wrap"><iframe id="ytPlayer" src="https://www.youtube.com/embed/${ytMatch[1]}?enablejsapi=1" allowfullscreen></iframe></div>`;
      setTimeout(async () => {
        await PimDB.Progress.set(SID, l.id, 100);
        await PimDB.Views.incrementFairly(SID, l.id);
        renderLessons();
      }, 60000);
    } else {
      inlineEl.innerHTML = `<div class="lmodal-video-wrap"><video id="lesVideoPlayer" controls controlsList="nodownload" oncontextmenu="return false" autoplay><source src="${l.videoUrl}"/></video></div>`;
      const v = document.getElementById('lesVideoPlayer');
      v.ontimeupdate = async () => {
        const pct = (v.currentTime / v.duration) * 100;
        if (pct > 0) await PimDB.Progress.set(SID, l.id, pct);
        if (pct >= 70) {
          const res = await PimDB.Views.incrementFairly(SID, l.id);
          if (res.success) renderLessons();
        }
      };
    }
  } else if (l.fileData) {
    if (l.fileType === 'application/pdf') {
      inlineEl.innerHTML = `<iframe src="${l.fileData}" class="lmodal-pdf-embed"></iframe>`;
      setTimeout(async () => {
        await PimDB.Progress.set(SID, l.id, 100);
        await PimDB.Views.incrementFairly(SID, l.id);
        renderLessons();
      }, 10000);
    } else if (l.fileType?.startsWith('image/')) {
      inlineEl.innerHTML = `<img src="${l.fileData}" style="width:100%;border-radius:12px"/>`;
      await PimDB.Progress.set(SID, l.id, 100);
      await PimDB.Views.incrementFairly(SID, l.id);
      renderLessons();
    }
  } else {
    inlineEl.innerHTML = '<p style="color:var(--text-muted);text-align:center">لا يوجد محتوى لهذا الدرس.</p>';
  }

  const linksEl = document.getElementById('modalLinks');
  linksEl.innerHTML = '';
  if (l.pdfUrl) linksEl.innerHTML += `<a class="lmodal-link pdf" href="${l.pdfUrl}" target="_blank">📄 PDF خارجي</a>`;
  renderLessons();
}

async function showLockMsg(id) {
  const lessons = await PimDB.Lessons.getByGrade(session.stage, session.grade);
  const l = lessons.find(x => x.id === id); if (!l) return;
  const check = await PimDB.Views.canView(SID, l);
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;bottom:28px;left:50%;transform:translateX(-50%);padding:13px 28px;background:linear-gradient(135deg,#d9324f,#ff5e7e);color:#fff;border-radius:50px;font-size:.87rem;font-weight:700;z-index:999;animation:cardInAnimation .3s ease';
  t.textContent = '🔒 ' + check.reason;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function closeModal() {
  document.getElementById('lessonModal').classList.remove('show');
  document.getElementById('modalInlineContent').innerHTML = '';
}

/* ────── HOMEWORK ────── */
async function renderHomework() {
  const hws = await PimDB.Homework.getByGrade(session.stage, session.grade);
  const subs = await PimDB.Submissions.getByStudent(SID);
  const grid = document.getElementById('homeworkGrid');

  if (!hws.length) {
    grid.innerHTML = `<div class="empty"><div class="empty-icon">📝</div><h3>لا توجد واجبات بعد</h3><p>لا توجد واجبات منشورة لصفك حالياً.</p></div>`;
    return;
  }

  const cards = await Promise.all(hws.map(async (h, i) => {
    const sub = subs.find(s => s.homeworkId === h.id);
    const expired = PimDB.Homework.isExpired(h);
    const isDone = !!sub;
    const linkedLesson = h.lessonId ? await PimDB.Lessons.getById(h.lessonId) : null;
    const progress = linkedLesson ? await PimDB.Progress.get(SID, h.lessonId) : 100;
    const isLockedByProgress = progress < 90;

    let statusHtml = '';
    if (isDone) statusHtml = '<div class="status-badge done">✅ تم التسليم</div>';
    else if (expired) statusHtml = '<div class="status-badge expired">⌛ انتهى الوقت</div>';
    else if (isLockedByProgress) statusHtml = '<div class="status-badge busy" style="background:rgba(217,50,79,.1);color:var(--error);border:1px solid rgba(217,50,79,.2)">🔒 الدرس مطلوب</div>';
    else statusHtml = '<div class="status-badge todo">⏳ لم يتم التسليم</div>';

    return `
    <div class="lesson-card hw-card ${expired && !isDone ? 'expired' : ''} ${isLockedByProgress ? 'locked' : ''}"
         style="animation-delay:${i * .06}s; ${isLockedByProgress ? 'opacity:.85' : ''}"
         onclick="handleHwClick('${h.id}')">
      <div class="lc-header">
        <div class="lesson-num" style="background:${(expired && !isDone) || isLockedByProgress ? '#555' : 'var(--accent)'};color:#0d0d1a">
          ${isLockedByProgress ? '🔒' : '📝'}
        </div>
        <div class="lc-info">
          <div class="lc-title">${h.title}</div>
          ${statusHtml}
        </div>
      </div>
      <div class="lc-body" style="padding-top:5px">
        <div style="font-size:.78rem;color:var(--text-muted);line-height:1.6">${h.description || 'واجب تفاعلي'}</div>
        <div style="font-size:.75rem;color:var(--accent);margin-top:6px;font-weight:700">🔢 عدد الأسئلة: ${h.questions.length}</div>
        ${isLockedByProgress && linkedLesson ?
        `<div style="font-size:.68rem;color:var(--error);margin-top:5px;background:rgba(217,50,79,.05);padding:5px;border-radius:6px;border:1px dashed rgba(217,50,79,.2)">
            يجب مشاهدة ${progress}% من: <strong>${linkedLesson.title}</strong>
          </div>` : ''}
        ${expired && h.expiresAt ? `<div style="font-size:.7rem;color:var(--error);margin-top:4px">تاريخ الإغلاق: ${fmtDate(h.expiresAt)}</div>` : ''}
      </div>
      <div class="lc-footer">
        <span>📅 ${fmtDate(h.createdAt)}</span>
        <span>${isDone ? 'بواسطتك' : (expired ? 'منتهي' : (isLockedByProgress ? 'مغلق' : 'متاح الآن'))}</span>
      </div>
    </div>`;
  }));
  grid.innerHTML = cards.join('');
}

async function handleHwClick(id) {
  const h = await PimDB.Homework.getById(id); if (!h) return;
  const subs = await PimDB.Submissions.getByStudent(SID);
  const sub = subs.find(s => s.homeworkId === id);
  const expired = PimDB.Homework.isExpired(h);
  const isDone = !!sub;
  const linkedLesson = h.lessonId ? await PimDB.Lessons.getById(h.lessonId) : null;
  const progress = linkedLesson ? await PimDB.Progress.get(SID, h.lessonId) : 100;
  if (progress < 90) {
    alert(`🔒 عذراً، يجب مشاهدة 90% على الأقل من درس "${linkedLesson.title}" لتتمكن من فتح هذا الواجب.\n\nتقدمك في الدرس: ${progress}%`);
    return;
  }
  if (expired && !isDone) {
    alert('🔒 عذراً، انتهى الوقت المخصص لهذا الواجب ولم يعد متاحاً للحل.');
    return;
  }
  openHomework(id);
}

let activeHwId = null;
async function openHomework(id) {
  const hw = await PimDB.Homework.getById(id); if (!hw) return;
  activeHwId = id;
  const allSubs = await PimDB.Submissions.getByStudent(SID);
  const sub = allSubs.find(s => s.homeworkId === id);

  document.getElementById('hwModalTitle').textContent = hw.title;
  document.getElementById('hwModalGrade').textContent = `🎓 ${hw.grade} · ${hw.questions.length} سؤال`;
  document.getElementById('hwModalDesc').textContent = hw.description || '';

  const container = document.getElementById('hwQuestionsContainer');
  container.innerHTML = hw.questions.map((q, idx) => {
    const prevAns = sub ? sub.answers.find(a => a.qIndex === idx)?.answer : null;
    const imgHtml = q.image ? `<img src="${q.image}" style="max-width:100%;max-height:250px;border-radius:12px;margin-bottom:12px;display:block;border:1px solid var(--border)"/>` : '';
    if (q.type === 'multiple') {
      return `
        <div class="q-solve-item">
          <div class="q-solve-text">${idx + 1}. ${q.text}</div>
          ${imgHtml}
          <div class="q-solve-options">
            ${q.options.filter(o => (o || '').trim()).map((opt, oIdx) => `
              <label class="opt-solve ${prevAns == oIdx ? 'selected' : ''}" onclick="${sub ? '' : 'selectOpt(this)'}">
                <input type="radio" name="q_${idx}" value="${oIdx}" ${prevAns == oIdx ? 'checked' : ''} ${sub ? 'disabled' : ''}/>
                ${opt}
              </label>
            `).join('')}
          </div>
        </div>`;
    } else {
      return `
        <div class="q-solve-item">
          <div class="q-solve-text">${idx + 1}. ${q.text}</div>
          ${imgHtml}
          ${sub ?
          `<img src="${prevAns}" style="max-width:100%;max-height:300px;border-radius:12px;border:1px solid var(--border)"/>` :
          `<div class="file-zone" style="padding:18px;border:1.5px dashed var(--primary);border-radius:14px;text-align:center;cursor:pointer" onclick="this.querySelector('input').click()">
              <input type="file" accept="image/*" style="display:none" onchange="handleAnsImg(this, ${idx})"/>
              <div id="ans_preview_${idx}">
                <div style="font-size:1.5rem;margin-bottom:5px">📷</div>
                <div style="font-size:.78rem;color:var(--text-muted)">اضغط هنا لتصوير أو رفع صورة الحل</div>
              </div>
            </div>`
        }
        </div>`;
    }
  }).join('');

  document.getElementById('btnSubmitHw').style.display = sub ? 'none' : 'block';
  document.getElementById('hwModal').classList.add('show');
}

let essayAnswers = {};
function handleAnsImg(input, idx) {
  const file = input.files[0]; if (!file) return;
  if (file.size > 2 * 1024 * 1024) { alert('⚠️ الصورة كبيرة جداً، يرجى اختيار صورة أصغر من 2MB'); return; }
  const reader = new FileReader();
  reader.onload = () => {
    essayAnswers[idx] = reader.result;
    document.getElementById('ans_preview_' + idx).innerHTML = `
      <img src="${reader.result}" style="max-width:100%;max-height:200px;border-radius:8px"/>
      <div style="font-size:.72rem;color:var(--success);margin-top:5px">✅ تم اختيار الصورة</div>`;
  };
  reader.readAsDataURL(file);
}

function selectOpt(label) {
  const radio = label.querySelector('input');
  document.querySelectorAll(`input[name="${radio.name}"]`).forEach(i => i.parentElement.classList.remove('selected'));
  label.classList.add('selected');
  radio.checked = true;
}

function closeHwModal() { document.getElementById('hwModal').classList.remove('show'); essayAnswers = {}; }

async function submitHomework() {
  if (!activeHwId) return;
  const hw = await PimDB.Homework.getById(activeHwId);
  const answers = [];
  const items = document.querySelectorAll('.q-solve-item');
  let allAnswered = true;

  items.forEach((item, idx) => {
    const q = hw.questions[idx];
    if (q.type === 'multiple') {
      const radio = item.querySelector('input[type="radio"]:checked');
      if (radio) answers.push({ qIndex: idx, answer: parseInt(radio.value) });
      else allAnswered = false;
    } else {
      if (essayAnswers[idx]) answers.push({ qIndex: idx, answer: essayAnswers[idx] });
      else allAnswered = false;
    }
  });

  if (!allAnswered) { alert('يرجى الإجابة على جميع الأسئلة ورفع صور الحل للأسئلة المقالية'); return; }
  const res = await PimDB.Submissions.add({ studentId: SID, homeworkId: activeHwId, answers });
  if (res && !res.success && res.message) { alert('❌ ' + res.message); return; }
  closeHwModal();
  renderHomework();
}

/* ────── RECHARGE ────── */
async function openRechargeModal() {
  const settings = await PimDB.Settings.get();
  document.getElementById('rechargeInstaPay').textContent = settings.instaPayId || '—';
  const wa = settings.whatsappContact || '';
  const cleanWa = wa.replace(/\D/g, '');
  const link = document.getElementById('rechargeWaitLink');
  if (link) link.href = `https://wa.me/${cleanWa}?text=${encodeURIComponent('السلام عليكم، قمت بتحويل مبلغ لشحن رصيدي في منصة Perfect in Math، مرفق صورة التحويل.')}`;
  document.getElementById('rechargeModal').classList.add('show');
}
function closeRechargeModal() { document.getElementById('rechargeModal').classList.remove('show'); }

/* ────── EXAMS ────── */
async function renderDashboardExams() {
  const exams = await PimDB.Exams.getByGrade(session.stage, session.grade);
  const subs = await PimDB.ExamSubmissions.getByStudent(SID);
  const grid = document.getElementById('examsGrid');

  let lessons = await PimDB.Lessons.getByGrade(session.stage, session.grade);
  lessons.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const lastLesson = lessons[0];
  const hwList = await PimDB.Homework.getByGrade(session.stage, session.grade);
  const lastLessonHw = lastLesson ? hwList.find(h => h.lessonId === lastLesson.id) : null;
  const lastLessonPct = lastLesson ? await PimDB.Progress.get(SID, lastLesson.id) : 100;
  const lastLessonFinished = lastLessonPct >= 90;
  const submissions = await PimDB.Submissions.getByStudent(SID);
  const lastHwFinished = lastLessonHw ? submissions.some(s => s.homeworkId === lastLessonHw.id) : true;
  const isLocked = !lastLessonFinished || !lastHwFinished;

  if (!exams.length) {
    grid.innerHTML = '<div class="empty"><h3>لا توجد اختبارات متاحة حالياً</h3></div>';
    return;
  }

  grid.innerHTML = exams.map((ex, i) => {
    const sub = subs.find(s => s.examId === ex.id);
    const done = !!sub;
    return `
    <div class="lesson-card ${isLocked ? 'locked' : ''}" style="animation-delay:${i * .05}s"
         onclick="${isLocked ? `alert('🔒 عذراً، يجب إنهاء الدرس الأخير وعمل واجبه أولاً.')` : (done ? `alert('لقد أتممت هذا الاختبار بالفعل.')` : `startExam('${ex.id}')`)}">
      <div class="lc-header">
        <div class="lesson-num" style="background:var(--gold);color:#0d0d1a;box-shadow:0 4px 12px rgba(255,184,0,.3)">${isLocked ? '🔒' : '🏆'}</div>
        <div class="lc-info">
          <div class="lc-title" style="color:var(--gold)">${ex.title}</div>
          <div class="status-badge ${done ? 'done' : 'todo'}">${done ? '✅ مكتمل' : '⏱️ ' + ex.durationMins + ' دقيقة'}</div>
        </div>
      </div>
      <div class="lc-body">
         <p style="font-size:.8rem;color:var(--text-muted);line-height:1.6">اختبار شامل لتقييم مستواك.</p>
         ${isLocked ? `<div style="font-size:.7rem;color:var(--error);background:rgba(217,50,79,.1);padding:8px;border-radius:10px;margin-top:8px;border:1px dashed var(--error)">🔒 مغلق: أكمل <strong>${lastLesson?.title || 'الدروس'}</strong> أولاً</div>` : ''}
      </div>
    </div>`;
  }).join('');
}

let examInterval = null;
let activeExamId = null;
let examEssayAnswers = {};

async function startExam(id) {
  const ex = await PimDB.Exams.getById(id); if (!ex) return;
  activeExamId = id; examEssayAnswers = {};
  document.getElementById('exModalTitle').textContent = ex.title;
  document.getElementById('exModalGrade').textContent = `🎓 الصف: ${ex.grade} · ⏱️ المدة: ${ex.durationMins} دقيقة`;

  const wrap = document.getElementById('exQuestionsWrap');
  wrap.innerHTML = ex.questions.map((q, idx) => `
    <div class="q-solve-item ex-q-item" style="border-bottom:1px solid rgba(255,255,255,.05);padding-bottom:15px;margin-bottom:15px">
      <div style="font-weight:800;font-size:1.05rem;margin-bottom:10px;display:flex;gap:10px">
        <span style="color:var(--gold)">#${idx + 1}</span><span>${q.text}</span>
      </div>
      ${q.image ? `<img src="${q.image}" style="max-width:100%;max-height:200px;border-radius:10px;margin-bottom:10px;display:block"/>` : ''}
      ${q.type === 'multiple' ? `
        <div class="opt-grid">
          ${q.options.map((opt, oIdx) => `
            <label class="opt-solve" onclick="selectExOpt(this)">
              <input type="radio" name="ex_q_${idx}" value="${oIdx}" style="display:none"/>
              <span>${opt}</span>
            </label>
          `).join('')}
        </div>
      ` : `
        <div class="essay-area">
          <input type="file" accept="image/*" onchange="uploadExEssay(${idx}, this)" id="ex_file_${idx}" style="display:none"/>
          <button onclick="document.getElementById('ex_file_${idx}').click()" class="btn-buy" style="background:rgba(255,184,0,.1);color:var(--gold);border-color:rgba(255,184,0,.2);width:100%">📸 ارفع صورة الحل</button>
          <div id="ex_ans_preview_${idx}" style="margin-top:10px"></div>
        </div>
      `}
    </div>`).join('');

  document.getElementById('examModal').classList.add('show');
  let secondsLeft = (parseInt(ex.durationMins) || 30) * 60;
  const timerEl = document.getElementById('exTimer');
  if (examInterval) clearInterval(examInterval);
  examInterval = setInterval(() => {
    secondsLeft--;
    const m = Math.floor(secondsLeft / 60), s = secondsLeft % 60;
    timerEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    if (secondsLeft <= 0) { clearInterval(examInterval); alert('⌛ انتهى وقت الاختبار! سيتم تسليمه تلقائياً.'); submitExam(true); }
  }, 1000);
}

function selectExOpt(label) {
  const radio = label.querySelector('input');
  label.parentElement.querySelectorAll('.opt-solve').forEach(l => l.classList.remove('selected'));
  label.classList.add('selected');
  radio.checked = true;
}

function uploadExEssay(idx, input) {
  const file = input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    examEssayAnswers[idx] = reader.result;
    document.getElementById('ex_ans_preview_' + idx).innerHTML = `<img src="${reader.result}" style="max-width:100%;max-height:150px;border-radius:8px"/>`;
  };
  reader.readAsDataURL(file);
}

async function submitExam(auto = false) {
  if (!activeExamId) return;
  const ex = await PimDB.Exams.getById(activeExamId);
  const answers = []; const items = document.querySelectorAll('.ex-q-item'); let missing = false;
  items.forEach((item, idx) => {
    const q = ex.questions[idx];
    if (q.type === 'multiple') {
      const radio = item.querySelector('input[type="radio"]:checked');
      if (radio) answers.push({ qIndex: idx, answer: parseInt(radio.value) });
      else missing = true;
    } else {
      if (examEssayAnswers[idx]) answers.push({ qIndex: idx, answer: examEssayAnswers[idx] });
      else missing = true;
    }
  });
  if (!auto && missing) { if (!confirm('⚠️ لم تقم بالإجابة على جميع الأسئلة. هل تريد التسليم على أي حال؟')) return; }
  let score = 0;
  answers.forEach(ans => { const q = ex.questions[ans.qIndex]; if (q.type === 'multiple' && q.correct === ans.answer) score++; });
  await PimDB.ExamSubmissions.add({ studentId: SID, examId: activeExamId, answers, score });
  if (examInterval) clearInterval(examInterval);
  document.getElementById('examModal').classList.remove('show');
  activeExamId = null;
  alert(`✅ تم تسليم الاختبار بنجاح.\nدرجتك في الأسئلة الاختيارية: ${score} من ${ex.questions.filter(q => q.type === 'multiple').length}`);
  renderDashboardExams();
}

/* ────── EVENTS ────── */
document.getElementById('lessonModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeModal(); });
document.getElementById('hwModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeHwModal(); });
document.getElementById('rechargeModal').addEventListener('click', e => { if (e.target === e.currentTarget) closeRechargeModal(); });


/* ────── INIT ────── */
await updateBalanceUI();
await renderLessons();
await renderHomework();
await renderDashboardExams();
