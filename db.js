/**
 * db.js — Complete Supabase Database Wrapper for Perfect In Math
 * This replaces the Firebase version entirely.
 */

const SUPABASE_URL = 'https://zgoqrbougdtqvobksvzh.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpnb3FyYm91Z2R0cXZvYmtzdnpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzUzOTYwNTEsImV4cCI6MjA5MDk3MjA1MX0.e6RCixcUaI2Ivy3Pkf84-FuvgyNU6D7URr8WRzu3AS8';

// Create Supabase Client (from loaded CDN - handles both supabase/Supabase variants)
const lib = window.supabase || window.Supabase;
const supabase = lib ? lib.createClient(SUPABASE_URL, SUPABASE_KEY) : null;

if (!supabase) {
  console.error("Supabase SDK not loaded! Make sure it's included in HTML.");
}


const PimDB = {
  Auth: {
    async login(email, password) {
      // Manual login check (to keep logic consistent with previous Firebase implementation)
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .eq('email', email)
        .eq('password', password)
        .maybeSingle();

      if (error) return { success: false, message: 'خطأ في قاعدة البيانات' };
      if (data) {
        const student = {
          ...data,
          role: 'student',
          fullName: data.full_name,
          firstName: data.full_name.split(' ')[0]
        };
        sessionStorage.setItem('pim_session', JSON.stringify(student));
        return { success: true, role: 'student', student };
      }

      // Check Admin/Assistant in settings
      const { data: sData } = await supabase.from('settings').select('*').eq('key', 'admin').maybeSingle();
      if (sData) {
        const admin = sData.value;
        if (admin.email === email && admin.password === password) {
          sessionStorage.setItem('pim_session', JSON.stringify({ name: 'Admin', role: 'admin' }));
          return { success: true, role: 'admin' };
        }
      }

      // Check Assistants (would be in a separate table usually)
      const { data: astData } = await supabase.from('assistants').select('*').eq('email', email).eq('password', password).maybeSingle();
      if (astData) {
        sessionStorage.setItem('pim_session', JSON.stringify({ ...astData, role: 'assistant' }));
        return { success: true, role: 'assistant' };
      }

      return { success: false, message: 'بيانات الدخول غير صحيحة' };
    },

    logout() {
      sessionStorage.removeItem('pim_session');
      window.location.href = 'index.html';
    },

    getSession() {
      const s = sessionStorage.getItem('pim_session');
      return s ? JSON.parse(s) : null;
    },

    requireRole(roles) {
      const s = this.getSession();
      if (!s) return window.location.href = 'index.html';
      const r = Array.isArray(roles) ? roles : [roles];
      if (!r.includes(s.role)) return window.location.href = 'index.html';
      return s;
    }
  },

  Students: {
    // Helper to translate snake_case to camelCase
    _map(s) {
      if (!s) return s;
      return {
        ...s,
        fullName: s.full_name,
        guardianPhone: s.guardian_phone,
        registeredAt: s.registered_at
      };
    },
    async getAll() {
      const { data } = await supabase.from('students').select('*').order('registered_at', { ascending: false });
      return (data || []).map(this._map);
    },

    async getById(id) {
      const { data } = await supabase.from('students').select('*').eq('id', id).maybeSingle();
      return this._map(data);
    },
    async register(obj) {
      // Logic: Merge names as Supabase table expects 'full_name'
      const fullName = `${obj.firstName || ''} ${obj.midName || ''} ${obj.lastName || ''}`.trim();

      const { data, error } = await supabase.from('students').insert([{
        full_name: fullName,
        email: obj.email,
        password: obj.password,
        phone: obj.phone,
        guardian_phone: obj.guardianPhone,
        stage: obj.stage,
        grade: obj.grade,
        status: 'pending',
        balance: 0
      }]).select().maybeSingle();

      if (error) {
        if (error.code === '23505') return { success: false, message: '⚠️ هذا البريد الإلكتروني مسجل بالفعل! حاول تسجيل الدخول.' };
        return { success: false, message: error.message };
      }

      return {
        success: true,
        student: { ...this._map(data), firstName: obj.firstName } 
      };

    },

    async approve(id) {
      await supabase.from('students').update({ status: 'approved' }).eq('id', id);
    },
    async reject(id) {
      await supabase.from('students').update({ status: 'rejected' }).eq('id', id);
    },
    async updateBalance(id, balance) {
      await supabase.from('students').update({ balance }).eq('id', id);
    },
    async delete(id) {
      await supabase.from('students').delete().eq('id', id);
    }

  },

  Lessons: {
    _map(l) {
      if (!l) return l;
      return {
        ...l,
        videoUrl: l.video_url,
        maxViews: l.max_views,
        activeDays: l.active_days,
        order: l.order_num,
        fileUrl: l.file_url,
        fileName: l.file_name,
        fileType: l.file_type
      };
    },
    async getAll() {
      const { data } = await supabase.from('lessons').select('*').order('order_num', { ascending: true });
      return (data || []).map(this._map);
    },
    async getByGrade(stage, grade) {
      const { data } = await supabase.from('lessons')
        .select('*')
        .eq('stage', stage)
        .eq('grade', grade)
        .order('order_num', { ascending: true });
      return (data || []).map(this._map);
    },
    async getById(id) {
      const { data } = await supabase.from('lessons').select('*').eq('id', id).maybeSingle();
      return this._map(data);
    },
    async add(obj) {
      const { error } = await supabase.from('lessons').insert([{
        title: obj.title,
        stage: obj.stage,
        grade: obj.grade,
        video_url: obj.videoUrl,
        description: obj.description,
        price: parseInt(obj.price) || 0,
        order_num: parseInt(obj.order) || 0,
        max_views: parseInt(obj.maxViews) || 0,
        active_days: parseInt(obj.activeDays) || 30,
        file_url: obj.fileUrl,
        file_name: obj.fileName,
        file_type: obj.fileType
      }]);
      if (error) return { success: false, message: error.message };
      return { success: true };
    },

    async delete(id) {
      await supabase.from('lessons').delete().eq('id', id);
    },
    isExpired(lesson) {
      if (!lesson) return true;
      if (!lesson.activeDays && !lesson.active_days) return false;
      const days = parseInt(lesson.activeDays || lesson.active_days) || 0;
      if (days === 0) return false;
      const created = new Date(lesson.created_at || lesson.createdAt || Date.now());
      const expiry = new Date(created.getTime() + days * 24 * 60 * 60 * 1000);
      return Date.now() > expiry.getTime();
    }
  },

  /* 
    Run this SQL once in Supabase to create purchases table:
    create table if not exists purchases (
      id uuid default gen_random_uuid() primary key,
      student_id text references students(id) on delete cascade,
      lesson_id uuid references lessons(id) on delete cascade,
      purchased_at timestamp with time zone default now()
    );
    alter table purchases disable row level security;
  */
  Purchases: {
    async hasPurchased(studentId, lessonId) {
      if (!studentId || !lessonId) return false;
      const { data } = await supabase
        .from('purchases')
        .select('id')
        .eq('student_id', studentId)
        .eq('lesson_id', lessonId)
        .maybeSingle();
      return !!data;
    },
    async buy(studentId, lessonId) {
      // 1. Already purchased?
      const already = await this.hasPurchased(studentId, lessonId);
      if (already) return { success: true, message: 'مشترى مسبقاً' };

      // 2. Get lesson price
      const { data: lesson } = await supabase.from('lessons').select('price').eq('id', lessonId).maybeSingle();
      if (!lesson) return { success: false, message: 'الدرس غير موجود' };
      const price = parseInt(lesson.price) || 0;

      // 3. Free lesson → just record purchase
      if (price === 0) {
        await supabase.from('purchases').insert([{ student_id: studentId, lesson_id: lessonId }]);
        return { success: true };
      }

      // 4. Check student balance
      const { data: student } = await supabase.from('students').select('balance').eq('id', studentId).maybeSingle();
      if (!student) return { success: false, message: 'بيانات الطالب غير موجودة' };
      const balance = parseInt(student.balance) || 0;
      if (balance < price) {
        return { success: false, message: `رصيدك غير كافٍ 💰\nالرصيد الحالي: ${balance} EGP\nسعر الدرس: ${price} EGP\n\nيرجى شحن رصيدك أولاً.` };
      }

      // 5. Deduct balance
      const { error: balErr } = await supabase.from('students').update({ balance: balance - price }).eq('id', studentId);
      if (balErr) return { success: false, message: 'فشل تحديث الرصيد: ' + balErr.message };

      // 6. Record purchase
      const { error: purErr } = await supabase.from('purchases').insert([{ student_id: studentId, lesson_id: lessonId }]);
      if (purErr) {
        // Rollback balance
        await supabase.from('students').update({ balance }).eq('id', studentId);
        return { success: false, message: 'فشل تسجيل الشراء: ' + purErr.message };
      }

      return { success: true };
    },
    async add(studentId, lessonId) {
      const { error } = await supabase.from('purchases').insert([{
        student_id: studentId,
        lesson_id: lessonId
      }]);
      return !error;
    },
    async getByStudent(studentId) {
      const { data } = await supabase
        .from('purchases')
        .select('lesson_id')
        .eq('student_id', studentId);
      return (data || []).map(p => p.lesson_id);
    }
  },


  Homework: {
    async getAll() {
      const { data } = await supabase.from('homeworks').select('*');
      return data || [];
    },
    async getByGrade(stage, grade) {
      const { data } = await supabase.from('homeworks').select('*').eq('stage', stage).eq('grade', grade);
      return (data || []).map(h => ({ ...h, lessonId: h.lesson_id }));
    },
    isExpired(hw) {
      if (!hw) return true;
      const days = parseInt(hw.active_days || hw.activeDays) || 0;
      if (days === 0) return false;
      const created = new Date(hw.created_at || hw.createdAt || Date.now());
      const expiry = new Date(created.getTime() + days * 24 * 60 * 60 * 1000);
      return Date.now() > expiry.getTime();
    },
    async add(obj) {
      await supabase.from('homeworks').insert([{
        title: obj.title,
        lesson_id: obj.lessonId || null,
        questions: obj.questions,
        grade: obj.grade,
        stage: obj.stage,
        active_days: parseInt(obj.activeDays) || 0
      }]);
    },
    async delete(id) {
      await supabase.from('homeworks').delete().eq('id', id);
    }
  },

  Submissions: {
    async add(obj) {
      await supabase.from('submissions').insert([{
        student_id: obj.studentId,
        homework_id: obj.homeworkId,
        answers: obj.answers,
        score: obj.score
      }]);
    },
    async getByHomework(hwId) {
      const { data } = await supabase.from('submissions').select('*').eq('homework_id', hwId);
      return data || [];
    },
    async getByStudent(sid) {
      const { data } = await supabase.from('submissions').select('*').eq('student_id', sid);
      return (data || []).map(s => ({ ...s, homeworkId: s.homework_id, studentId: s.student_id, submittedAt: s.submitted_at }));
    }
  },

  /* 
    Run once in Supabase SQL Editor:
    create table if not exists progress (
      id uuid default gen_random_uuid() primary key,
      student_id text references students(id) on delete cascade,
      lesson_id uuid references lessons(id) on delete cascade,
      percent numeric default 0,
      updated_at timestamp with time zone default now(),
      unique(student_id, lesson_id)
    );
    alter table progress disable row level security;
  */
  Progress: {
    async get(studentId, lessonId) {
      if (!studentId || !lessonId) return 0;
      const { data } = await supabase.from('progress').select('percent').eq('student_id', studentId).eq('lesson_id', lessonId).maybeSingle();
      return data ? data.percent : 0;
    },
    async set(studentId, lessonId, percent) {
      if (!studentId || !lessonId) return;
      await supabase.from('progress').upsert({ student_id: studentId, lesson_id: lessonId, percent, updated_at: new Date().toISOString() }, { onConflict: 'student_id,lesson_id' });
    }
  },

  ExamSubmissions: {
    async getByStudent(studentId) {
      if (!studentId) return [];
      const { data } = await supabase.from('exam_submissions').select('*').eq('student_id', studentId);
      return (data || []).map(s => ({
        ...s,
        examId: s.exam_id,
        studentId: s.student_id,
        submittedAt: s.submitted_at
      }));
    },
    async getByExam(examId) {
      const { data } = await supabase.from('exam_submissions').select('*').eq('exam_id', examId);
      return (data || []).map(s => ({
        ...s,
        examId: s.exam_id,
        studentId: s.student_id,
        submittedAt: s.submitted_at
      }));
    },
    async add(obj) {
      const { error } = await supabase.from('exam_submissions').insert([{
        student_id: obj.studentId,
        exam_id: obj.examId,
        answers: obj.answers,
        score: obj.score
      }]);
      if (error) return { success: false, message: error.message };
      return { success: true };
    }
  },

  Settings: {
    async get() {
      const { data } = await supabase.from('settings').select('*');
      const settings = {};
      data.forEach(item => settings[item.key] = item.value);
      return settings;
    },
    async set(obj) {
      for (const key in obj) {
        await supabase.from('settings').upsert({ key: key, value: obj[key] });
      }
    }
  },

  Assistants: {
    async getAll() {
      const { data } = await supabase.from('assistants').select('*');
      return data || [];
    },
    async add(obj) {
      const { error } = await supabase.from('assistants').insert([obj]);
      if (error) return { success: false, message: error.message };
      return { success: true };
    },
    async delete(id) {
      await supabase.from('assistants').delete().eq('id', id);
    }
  },

  Exams: {
    async getAll() {
      const { data } = await supabase.from('exams').select('*');
      return data || [];
    },
    async getByGrade(stage, grade) {
      const { data } = await supabase.from('exams').select('*').eq('stage', stage).eq('grade', grade);
      return data || [];
    },
    async add(obj) {
      await supabase.from('exams').insert([obj]);
    },
    async delete(id) {
      await supabase.from('exams').delete().eq('id', id);
    }
  },

  Views: {
    async getAll() {
      const { data } = await supabase.from('lesson_views').select('*');
      return data || [];
    },
    async get(studentId, lessonId) {
      const { data } = await supabase.from('lesson_views').select('*').eq('student_id', studentId).eq('lesson_id', lessonId).maybeSingle();
      return data || { count: 0 };
    },
    async recordEntry(studentId, lessonId) {
      const { data: existing } = await supabase.from('lesson_views').select('*').eq('student_id', studentId).eq('lesson_id', lessonId).maybeSingle();
      if (existing) {
        const { data } = await supabase.from('lesson_views').update({ count: existing.count + 1 }).eq('id', existing.id).select().single();
        return data;
      } else {
        const { data } = await supabase.from('lesson_views').insert([{ student_id: studentId, lesson_id: lessonId, count: 1 }]).select().single();
        return data;
      }
    },
    async canView(studentId, lesson) {
      if (!studentId || !lesson) return { allowed: false, reason: 'invalid' };
      // Check expiry
      if (PimDB.Lessons.isExpired(lesson)) return { allowed: false, reason: 'expired' };
      // Check view count
      const maxV = parseInt(lesson.maxViews || lesson.max_views) || 0;
      if (maxV === 0) return { allowed: true };
      const rec = await PimDB.Views.get(studentId, lesson.id);
      const used = rec.count || 0;
      if (used >= maxV) return { allowed: false, reason: 'views_exceeded' };
      return { allowed: true };
    },
    async incrementFairly(studentId, lessonId) {
      const existing = await PimDB.Views.get(studentId, lessonId);
      const newCount = (existing.count || 0) + 1;
      await supabase.from('lesson_views').upsert(
        { student_id: studentId, lesson_id: lessonId, count: newCount },
        { onConflict: 'student_id,lesson_id' }
      );
      return { success: true, count: newCount };
    }
  },


  VideoDB: {
    /** Upload a file (video/pdf/image) to Supabase Storage Bucket 'videos' */
    async save(id, blob) {
      const { data, error } = await supabase.storage
        .from('videos')
        .upload(id, blob, { upsert: true });

      if (error) {
        console.error("Storage Error:", error);
        throw new Error(error.message + " (تأكد من إنشاء مساحة تخزين باسم 'videos' في Supabase وجعلها Public)");
      }

      const { data: { publicUrl } } = supabase.storage
        .from('videos')
        .getPublicUrl(id);

      return { downloadURL: publicUrl, path: data.path };
    },

    async delete(path) {
      await supabase.storage.from('videos').remove([path]);
    }
  }
};


window.supabase = supabase;
window.PimDB = PimDB;
export default PimDB;
