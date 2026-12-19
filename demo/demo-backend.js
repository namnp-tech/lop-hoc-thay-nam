/* Bản demo: giả lập Supabase ngay trong trình duyệt (localStorage), có dữ liệu mẫu.
   Dùng chung app.js với bản thật, nên mọi tính năng trong demo giống hệt bản thật. */
(function () {
  const KEY = 'lophocthaynam.demo.v2';
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const addDays = n => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
  let n = 0; const id = () => 'd' + Date.now().toString(36) + (++n);
  const TL = 'https://dapxe.info/tailieu';

  function seed() {
    const T = {teachers: [{user_id: 'gv', display_name: 'Thầy Nam'}], classes: [], students: [], sessions: [], posts: [], reviews: [], fan_items: [], attendance: [], checkin_codes: []};
    const names = ['Nguyễn Minh Anh', 'Trần Gia Bảo', 'Lê Thu Hà', 'Phạm Quốc Huy', 'Võ Ngọc Lan', 'Đặng Hoàng Long', 'Bùi Khánh Linh', 'Hồ Thanh Tâm', 'Đỗ Phương Thảo', 'Ngô Đức Trí', 'Huỳnh Bảo Ngọc', 'Lý Tuấn Kiệt'];
    const cl = [['Quản trị chiến lược', 'UEH', 'Đại học', 'HK1 2026-2027', 'QTCL26', '3122', 10, 0], ['Khởi nghiệp sáng tạo', 'UEH', 'Đại học', 'HK1 2026-2027', 'KNST26', '3123', 8, 2], ['Quản trị học', 'Trường đại học đối tác', 'Đại học', 'HK1 2026-2027', 'QTH26X', '2201', 7, 4], ['Tư duy kinh doanh', 'Vinschool', 'Lớp 11', 'Năm học 2026-2027', 'VS11AA', 'HS11', 9, 1]];
    const learned = ['Hiểu cách đặt mục tiêu rõ ràng hơn.', 'Biết dùng ma trận để so sánh các lựa chọn.', 'Thấy được vì sao phải nhìn cả đối thủ.', 'Học được cách làm việc nhóm hiệu quả.'];
    cl.forEach(([name, school, level, term, join, pre, cnt, off], ci) => {
      const c = {id: 'c' + ci, name, school, level, term, code: '', join_code: join, archived: false, created_at: addDays(-30 + ci).toISOString()};
      T.classes.push(c);
      const sts = names.slice(off, off + cnt).map((nm, i) => ({id: c.id + 's' + i, class_id: c.id, mssv: pre + (101 + i), name: nm, email: '', user_id: i % 4 !== 3 ? 'u_' + c.id + 's' + i : null, joined_at: null}));
      T.students.push(...sts);
      ['Giới thiệu môn học và cách học', 'Phân tích môi trường', 'Ra quyết định và trình bày', 'Thực hành tình huống'].forEach((title, k) => {
        const s = {id: c.id + 'b' + k, class_id: c.id, no: k + 1, title, date: ymd(addDays((k - 2) * 7)), links: [{label: 'Bài giảng buổi ' + (k + 1), url: TL}], note: k === 2 ? 'Đọc trước tình huống trên trang tài liệu.' : '', review_open: k <= 2, checkin_open: false};
        T.sessions.push(s);
        if (k <= 1) sts.forEach((st, i) => {
          T.attendance.push({session_id: s.id, student_id: st.id, class_id: c.id, status: (i + k) % 7 === 0 ? 'absent' : (i + k) % 5 === 0 ? 'late' : 'present', self_checkin: !!st.user_id, at: s.date});
          if (st.user_id && (i + k) % 5) T.reviews.push({id: id(), session_id: s.id, class_id: c.id, student_id: st.id, learned: learned[(i + k) % 4], question: i % 3 ? '' : 'Làm sao áp dụng vào dự án thật của nhóm em?', stars: 4 + ((i + k) % 2), share: i % 2 === 0, featured: false, created_at: addDays((k - 2) * 7 + 1).toISOString()});
        });
      });
      T.posts.push({id: id(), class_id: c.id, author: 'gv', author_name: 'Thầy Nam', student_id: null, is_teacher: true, text: 'Chào cả lớp! Từ nay mọi thông báo, tài liệu, điểm danh và review đều ở cổng này, các bạn không cần vào thêm nhóm hay trang nào khác.', pinned: true, created_at: addDays(-14).toISOString()});
      T.posts.push({id: id(), class_id: c.id, author: sts[0].user_id, author_name: sts[0].name, student_id: sts[0].id, is_teacher: false, text: 'Dạ thầy ơi, buổi tới mình có cần mang laptop không ạ?', pinned: false, created_at: addDays(-2).toISOString()});
      T.posts.push({id: id(), class_id: c.id, author: 'gv', author_name: 'Thầy Nam', student_id: null, is_teacher: true, text: 'Có em nhé, buổi tới cả lớp làm bài thực hành trên máy.', pinned: false, created_at: addDays(-1).toISOString()});
    });
    return T;
  }
  let T; try { T = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!T || !T.attendance) T = seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(T)); } catch (e) {} };

  const IMG = {};
  let uid = 'gv';
  const isT = () => uid === 'gv';
  const mySt = () => T.students.filter(s => s.user_id === uid);
  const member = cid => mySt().some(s => s.class_id === cid);
  const visible = (t, r) => {
    if (isT()) return true;
    if (t === 'classes') return member(r.id);
    if (t === 'students') return r.user_id === uid;
    if (t === 'sessions' || t === 'posts') return member(r.class_id);
    if (t === 'reviews' || t === 'attendance') return mySt().some(s => s.id === r.student_id);
    if (t === 'teachers') return r.user_id === uid;
    return false;
  };
  const err = m => ({data: null, error: {message: m}});
  const defaults = {classes: {archived: false, code: '', term: '', level: 'Đại học'}, students: {email: '', user_id: null}, sessions: {links: [], note: '', review_open: false, checkin_open: false}, posts: {pinned: false}, reviews: {featured: false, question: ''}};

  function B(t) {
    let op = 'select', rows = null, f = [], single = false, patch = null;
    const b = {
      select() { return b; }, order() { return b; },
      eq(k, v) { f.push(r => r[k] === v); return b; }, in(k, v) { f.push(r => v.includes(r[k])); return b; },
      maybeSingle() { single = true; return b; }, single() { single = true; return b; },
      insert(r) { op = 'ins'; rows = [].concat(r); return b; }, upsert(r) { op = 'ups'; rows = [].concat(r); return b; },
      update(p) { op = 'upd'; patch = p; return b; }, delete() { op = 'del'; return b; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); }
    };
    function run() {
      const m = r => visible(t, r) && f.every(x => x(r));
      let data = null;
      if (op === 'select') data = JSON.parse(JSON.stringify(T[t].filter(m)));
      else if (!isT() && !['posts', 'reviews'].includes(t)) return err('Bạn không có quyền thực hiện thao tác này');
      else if (op === 'ins') {
        data = [];
        for (const r0 of rows) {
          const r = {id: id(), created_at: new Date().toISOString(), ...defaults[t], ...r0};
          if (t === 'classes' && T.classes.some(c => c.join_code === r.join_code)) return {data: null, error: {code: '23505', message: 'trùng mã'}};
          if (t === 'posts') {
            if (isT()) Object.assign(r, {author: 'gv', author_name: 'Thầy Nam', is_teacher: true, student_id: null});
            else { const s = mySt().find(x => x.class_id === r.class_id); if (!s) return err('Bạn chưa vào lớp này'); Object.assign(r, {author: uid, author_name: s.name, is_teacher: false, pinned: false, student_id: s.id}); }
          }
          if (t === 'reviews' && !isT()) {
            const ses = T.sessions.find(x => x.id === r.session_id);
            if (!ses || !ses.review_open) return err('Buổi này chưa mở nhận review');
            const s = mySt().find(x => x.class_id === ses.class_id); if (!s) return err('Bạn chưa vào lớp này');
            if (T.reviews.some(x => x.session_id === ses.id && x.student_id === s.id)) return {data: null, error: {code: '23505', message: 'dup'}};
            Object.assign(r, {class_id: ses.class_id, student_id: s.id, featured: false});
          }
          if (t === 'students' && T.students.some(s => s.class_id === r.class_id && s.mssv === r.mssv)) continue;
          T[t].push(r); data.push(r);
        }
        if (single) data = data[0];
      } else if (op === 'ups') {
        rows.forEach(r => { const k = t === 'attendance' ? (x => x.session_id === r.session_id && x.student_id === r.student_id) : (x => x.session_id === r.session_id); const e = T[t].find(k); e ? Object.assign(e, r) : T[t].push({...r}); });
        data = rows;
      } else if (op === 'upd') { if (!isT()) return err('Không có quyền'); T[t].filter(m).forEach(r => Object.assign(r, patch)); }
      else if (op === 'del') { if (!isT()) return err('Không có quyền'); T[t] = T[t].filter(r => !m(r)); }
      if (single && Array.isArray(data)) data = data[0] || null;
      save();
      return {data, error: null};
    }
    return b;
  }

  async function rpc(name, a) {
    if (name === 'join_class') {
      const c = T.classes.find(x => x.join_code === String(a.p_join).trim().toUpperCase() && !x.archived);
      if (!c) return err('Không tìm thấy lớp với mã này');
      const s = T.students.find(x => x.class_id === c.id && x.mssv === String(a.p_mssv).trim());
      if (!s) return err('Mã số này không có trong danh sách lớp. Hãy nhắn thầy.');
      if (s.user_id && s.user_id !== uid) return err('Mã số này đã được một tài khoản khác dùng. Hãy nhắn thầy để mở lại.');
      s.user_id = uid; s.joined_at = new Date().toISOString(); save(); return {data: c.id, error: null};
    }
    if (name === 'teacher_reset_password') { const st = T.students.find(x => x.id === a.p_student); if (!st || !st.user_id) return err('Người học này chưa vào lớp trên cổng'); return {data: Math.random().toString(36).slice(2, 10), error: null}; }
    if (name === 'self_checkin') {
      const ses = T.sessions.find(x => x.id === a.p_session);
      if (!ses || !ses.checkin_open) return err('Buổi này chưa mở điểm danh');
      const k = T.checkin_codes.find(x => x.session_id === ses.id);
      if (!k || String(a.p_code).trim().toUpperCase() !== k.code) return err('Mã điểm danh không đúng');
      const s = mySt().find(x => x.class_id === ses.class_id); if (!s) return err('Bạn chưa vào lớp này');
      const ex = T.attendance.find(x => x.session_id === ses.id && x.student_id === s.id);
      if (ex && ex.status === 'absent') Object.assign(ex, {status: 'present', self_checkin: true, at: new Date().toISOString()});
      if (!ex) T.attendance.push({session_id: ses.id, student_id: s.id, class_id: ses.class_id, status: 'present', self_checkin: true, at: new Date().toISOString()});
      save(); return {data: 'ok', error: null};
    }
    return err('Không hỗ trợ');
  }

  let cb = null;
  const sessionFor = u => ({user: {id: u, email: u === 'gv' ? 'Giảng viên (demo)' : 'Người học (demo)'}});
  window.DEMO = {
    as(u) { uid = u; cb && cb('SIGNED_IN', sessionFor(u)); },
    reset() { T = seed(); save(); uid = 'gv'; cb && cb('SIGNED_IN', sessionFor('gv')); },
    learners() { return T.students.filter(s => s.user_id).map(s => ({uid: s.user_id, name: s.name, cls: T.classes.find(c => c.id === s.class_id)?.name || ''})); },
    peek() { const c = T.checkin_codes.at(-1); return c && T.sessions.find(s => s.id === c.session_id)?.checkin_open ? c.code : ''; },
    newLearner() { return 'new_' + id(); }
  };
  window.supabase = {createClient() {
    return {
      from: B, rpc, removeAllChannels() {},
      storage: {from() { return {
        async upload(path, blob) { if (!isT()) return err('Không có quyền'); const r = await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); }); IMG[path] = r; try { sessionStorage.setItem('img:' + path, r); } catch (e) {} return {data: {path}, error: null}; },
        async createSignedUrls(paths) { return {data: paths.map(p => ({path: p, signedUrl: IMG[p] || (() => { try { return sessionStorage.getItem('img:' + p); } catch (e) { return null; } })()})), error: null}; },
        async remove(paths) { paths.forEach(p => delete IMG[p]); return {data: null, error: null}; }
      }; }}, channel() { return {on() { return this; }, subscribe() {}}; },
      auth: {
        onAuthStateChange(f) { cb = f; setTimeout(() => f('SIGNED_IN', sessionFor(uid)), 0); },
        signOut() { window.DEMO.as('gv'); }, signUp: async () => err('Bản demo không tạo tài khoản'), signInWithPassword: async () => err('Bản demo không đăng nhập'), updateUser: async () => ({data: {}, error: null}), resetPasswordForEmail: async () => ({data: {}, error: null})
      }
    };
  }};
  window.APP_CONFIG = {SUPABASE_URL: 'https://demo.local', SUPABASE_ANON_KEY: 'demo', DEFAULT_MATERIALS: TL, FANPAGE_TAG: '#CongDongHocThayNam'};
})();
