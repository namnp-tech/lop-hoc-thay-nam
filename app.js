/* Cổng học tập "Lớp học thầy Nam" — giao diện dùng Supabase */
{
const CFG = window.APP_CONFIG || {};
const TL = CFG.DEFAULT_MATERIALS || 'https://dapxe.info/tailieu';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const today = () => ymd(new Date());
const fmtD = s => { const [, m, d] = String(s).slice(0, 10).split('-'); return d + '/' + m; };
const fmtT = iso => { const d = new Date(iso); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const joinCode = () => Array.from({length: 6}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const toast = m => { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', 2600); };
const copy = t => navigator.clipboard?.writeText(t).then(() => toast('Đã sao chép'), () => toast('Không sao chép được, hãy bôi đen và copy'));

if (!window.supabase || !CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('YOUR-PROJECT')) {
  $('app').innerHTML = '<div class="empty">Chưa cấu hình Supabase. Mở file <b>config.js</b> và điền SUPABASE_URL, SUPABASE_ANON_KEY (xem HUONG-DAN.md).</div>';
  throw new Error('missing config');
}
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);

let user = null, isTeacher = false, teacherName = 'Thầy Nam';
let db = {classes: [], sessions: [], posts: [], reviews: [], fan: [], att: [], codes: []};
const ST = {present: ['Có mặt', 'C', 'ok'], late: ['Đi trễ', 'T', 'ok'], excused: ['Vắng có phép', 'P', ''], absent: ['Vắng', 'V', 'bad']};
const present = a => a && (a.status === 'present' || a.status === 'late');
const ui = {cls: null, tab: 'feed', scls: null, archived: false};

let imgUrl = {}, pending = [];
async function signImages() {
  const paths = [...new Set([...db.posts, ...db.fan].flatMap(p => p.images || []))].filter(x => !imgUrl[x]);
  if (!paths.length || !sb.storage) return;
  const {data} = await sb.storage.from('post-images').createSignedUrls(paths, 60 * 60 * 24);
  (data || []).forEach(d => { if (d.signedUrl) imgUrl[d.path] = d.signedUrl; });
}
async function shrink(file) {
  if (file.type === 'image/gif' || !window.createImageBitmap) return file;
  try {
    const bm = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bm.width * k); cv.height = Math.round(bm.height * k);
    cv.getContext('2d').drawImage(bm, 0, 0, cv.width, cv.height);
    const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
    return b && b.size < file.size ? b : file;
  } catch (e) { return file; }
}
const extOf = b => ({'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif'}[b.type] || 'jpg');
const rid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

async function q(p) { const {data, error} = await p; if (error) { toast(error.message); throw error; } return data; }

/* ---------- Tải dữ liệu (RLS tự lọc theo người đăng nhập) ---------- */
async function load() {
  const [classes, students, sessions, posts, reviews, fan, att, codes] = await Promise.all([
    q(sb.from('classes').select('*').order('created_at')),
    q(sb.from('students').select('*').order('mssv')),
    q(sb.from('sessions').select('*').order('no')),
    q(sb.from('posts').select('*').order('created_at')),
    q(sb.from('reviews').select('*').order('created_at')),
    isTeacher ? q(sb.from('fan_items').select('*').order('created_at')) : [],
    q(sb.from('attendance').select('*')),
    isTeacher ? q(sb.from('checkin_codes').select('*')) : []
  ]);
  db = {
    classes: classes.map(c => ({...c, students: students.filter(s => s.class_id === c.id)})),
    sessions, posts, reviews, fan, att, codes
  };
  await signImages();
}
const cls = id => db.classes.find(c => c.id === id);
const sessOf = id => db.sessions.filter(s => s.class_id === id).sort((a, b) => a.no - b.no);
const joined = c => c.students.filter(s => s.user_id);
function rate(c) {
  const ss = sessOf(c.id).filter(s => s.review_open), j = joined(c).length;
  if (!ss.length || !j) return 0;
  const n = db.reviews.filter(r => ss.some(s => s.id === r.session_id)).length;
  return Math.round(100 * n / (ss.length * j));
}
const stuName = (c, id) => c.students.find(s => s.id === id)?.name || 'Người học';

/* ---------- Đăng nhập ---------- */
function authView(mode = 'in') {
  $('hero').innerHTML = `<div class="wrap"><div><h1>Một cổng cho cả lớp học</h1><p>Tài liệu từng buổi, thông báo, hỏi thầy và nộp review sau buổi học: tất cả ở đây.</p></div></div>`;
  $('app').innerHTML = `<div class="card auth"><div class="tabs" role="tablist"><button role="tab" aria-selected="${mode === 'in'}" data-m="in">Đăng nhập</button><button role="tab" aria-selected="${mode === 'up'}" data-m="up">Tạo tài khoản người học</button></div>
  <form id="af"><label for="ae">Email</label><input id="ae" type="email" autocomplete="email" required>
  <label for="ap">Mật khẩu${mode === 'up' ? ' (ít nhất 6 ký tự)' : ''}</label><input id="ap" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="6" required>
  ${mode === 'up' ? '<p class="note">Sau khi tạo tài khoản, bạn nhập mã lớp thầy gửi và mã số sinh viên để vào lớp.</p>' : `<p class="note"><button type="button" class="lnk" id="forgot">Quên mật khẩu?</button></p>`}
  <p class="err" id="aerr"></p><div class="acts"><button class="pri">${mode === 'up' ? 'Tạo tài khoản' : 'Đăng nhập'}</button></div></form></div>`;
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => authView(b.dataset.m));
  if ($('forgot')) $('forgot').onclick = () => forgotDlg($('ae').value.trim());
  $('af').onsubmit = async e => {
    e.preventDefault(); $('aerr').textContent = '';
    const email = $('ae').value.trim(), password = $('ap').value;
    const {data, error} = mode === 'up' ? await sb.auth.signUp({email, password}) : await sb.auth.signInWithPassword({email, password});
    if (error) { $('aerr').textContent = error.message === 'Invalid login credentials' ? 'Sai email hoặc mật khẩu.' : error.message; return; }
    if (mode === 'up' && !data.session) $('aerr').textContent = 'Hãy mở email để xác nhận tài khoản rồi đăng nhập.';
  };
}

function forgotDlg(email) {
  const mail = CFG.EMAIL_RESET;
  dlg(`<form><h2>Quên mật khẩu</h2>${mail ? `<p class="note">Nhập email bạn dùng để đăng nhập. Cổng sẽ gửi một đường link đặt lại mật khẩu vào email đó (xem cả mục Thư rác).</p><label for="fe">Email</label><input id="fe" name="e" type="email" required value="${esc(email || '')}"><p class="err" id="ferr"></p>` : ''}
  <p class="note">${mail ? 'Không nhận được email? ' : ''}Nhắn thầy qua lớp hoặc email kèm <b>mã số sinh viên</b>. Thầy bấm "Cấp lại mật khẩu" trong danh sách lớp và gửi bạn mật khẩu tạm; đăng nhập xong bạn bấm "Đổi mật khẩu" ở góc trên để đặt mật khẩu mới.</p>
  <div class="acts"><button type="button" data-x>Đóng</button>${mail ? '<button class="pri">Gửi link đặt lại</button>' : ''}</div></form>`, async fd => {
    if (!mail) return;
    const {error} = await sb.auth.resetPasswordForEmail(String(fd.get('e')).trim(), {redirectTo: location.origin + location.pathname});
    if (error) { $('ferr').textContent = /rate|security purposes/i.test(error.message) ? 'Bạn vừa yêu cầu rồi, đợi một lúc rồi thử lại.' : /sending/i.test(error.message) ? 'Cổng chưa gửi được email lúc này. Bạn nhắn thầy để được cấp mật khẩu tạm nhé.' : error.message; return false; }
    toast('Đã gửi. Mở email và bấm vào đường link để đặt mật khẩu mới.');
  });
}
function pwDlg(recovery) {
  dlg(`<form><h2>${recovery ? 'Đặt mật khẩu mới' : 'Đổi mật khẩu'}</h2><label for="np1">Mật khẩu mới (ít nhất 6 ký tự)</label><input id="np1" name="p1" type="password" autocomplete="new-password" minlength="6" required>
  <label for="np2">Nhập lại mật khẩu mới</label><input id="np2" name="p2" type="password" autocomplete="new-password" minlength="6" required><p class="err" id="nperr"></p>
  <div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Lưu mật khẩu</button></div></form>`, async fd => {
    if (fd.get('p1') !== fd.get('p2')) { $('nperr').textContent = 'Hai mật khẩu chưa giống nhau.'; return false; }
    const {error} = await sb.auth.updateUser({password: String(fd.get('p1'))});
    if (error) { $('nperr').textContent = /different from the old/i.test(error.message) ? 'Mật khẩu mới phải khác mật khẩu cũ.' : error.message; return false; }
    toast('Đã lưu mật khẩu mới.');
  });
}
$('pw').onclick = () => pwDlg(false);

async function start(session) {
  user = session?.user || null;
  $('out').style.display = user ? '' : 'none'; $('pw').style.display = user ? '' : 'none';
  $('me').textContent = user ? user.email : '';
  if (!user) { $('myCls').style.display = 'none'; return authView(); }
  const t = await q(sb.from('teachers').select('display_name').maybeSingle());
  isTeacher = !!t; if (t) teacherName = t.display_name; ui.tab = isTeacher ? 'feed' : 'sess';
  if (!t && sb.rpc && (await sb.rpc('teacher_vacant')).data === true) return claimView();
  await load(); render();
  sb.removeAllChannels();
  sb.channel('posts').on('postgres_changes', {event: '*', schema: 'public', table: 'posts'}, async () => {
    db.posts = await q(sb.from('posts').select('*').order('created_at'));
    await signImages();
    if (ui.tab === 'feed' && !$('dlg').open && !($('ct') && $('ct').value) && !pending.length) render();
  }).subscribe();
  if (!isTeacher && !window._stuPoll) window._stuPoll = setInterval(stuRefresh, 20000);
}
// Người học: tự cập nhật buổi học để thấy nút Điểm danh ngay khi thầy mở, không cần tải lại trang
let stuBusy = false;
async function stuRefresh() {
  if (isTeacher || stuBusy || document.hidden || $('dlg').open || ui.tab !== 'sess' || !user) return;
  stuBusy = true;
  try { await load(); if (!$('dlg').open && ui.tab === 'sess') render(); } catch (e) {} finally { stuBusy = false; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) stuRefresh(); });
$('out').onclick = () => sb.auth.signOut();
let lastUid;
sb.auth.onAuthStateChange((ev, s) => {
  if (ev === 'PASSWORD_RECOVERY') setTimeout(() => pwDlg(true), 800);
  const uid = s?.user?.id || null;
  if (uid === lastUid && ev !== 'SIGNED_OUT') return;
  lastUid = uid; setTimeout(() => start(s), 0);
});

function claimView() {
  hero('Cổng chưa có giảng viên', 'Đây là lần đăng nhập đầu tiên. Nếu thầy là chủ cổng, hãy nhận quyền giảng viên. Chỉ người đầu tiên nhận được.', []);
  $('hero').querySelector('.kpis').remove();
  $('app').innerHTML = `<form class="card auth" id="clf"><h2>Nhận quyền giảng viên</h2><label for="cn">Tên hiển thị với người học</label><input id="cn" value="Thầy Nam"><p class="err" id="clerr"></p><div class="acts"><button class="pri">Tôi là giảng viên</button></div></form>`;
  $('clf').onsubmit = async e => {
    e.preventDefault();
    const {error} = await sb.rpc('claim_teacher', {p_name: $('cn').value});
    if (error) { $('clerr').textContent = error.message; return; }
    start((await sb.auth.getSession()).data.session);
  };
}
function render() { isTeacher ? teacher() : student(); }
function hero(title, sub, kp) {
  $('hero').innerHTML = `<div class="wrap"><div><h1>${title}</h1><p>${sub}</p></div><div class="kpis">${kp.map((k, i) => `<div class="kpi ${i === 0 ? 'hl' : ''}"><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div></div>`;
}
async function act(fn, msg) { try { await fn(); await load(); render(); if (msg) toast(msg); } catch (e) { console.error(e); } }

/* ================= GIẢNG VIÊN ================= */
function teacher() {
  $('myCls').style.display = 'none';
  if (ui.cls && cls(ui.cls)) return tClass(cls(ui.cls));
  const list = db.classes.filter(c => c.archived === ui.archived);
  const act0 = db.classes.filter(c => !c.archived);
  const schools = [...new Set(list.map(c => c.school))];
  hero('Tất cả lớp của thầy ở một nơi', 'Danh sách lớp, trao đổi, tài liệu từng buổi và review sau buổi học nằm chung một cổng. Người học chỉ cần nhớ một đường link và mã lớp.',
    [[act0.length, 'lớp đang dạy'], [act0.reduce((a, c) => a + c.students.length, 0), 'người học'], [new Set(act0.map(c => c.school)).size, 'trường']]);
  $('app').innerHTML = `<div class="row"><h2>${ui.archived ? 'Lớp đã lưu trữ' : 'Lớp học'}</h2><span class="sp"></span><button class="sm" id="arc">${ui.archived ? '← Lớp đang dạy' : 'Lớp đã lưu trữ'}</button><button class="sm" id="toFan">Hàng chờ Fanpage (${db.fan.length})</button><button class="pri sm" id="newC">+ Tạo lớp mới</button></div>
  ${list.length ? '' : '<div class="empty" style="margin-top:20px">Chưa có lớp nào. Bấm "Tạo lớp mới" để bắt đầu.</div>'}
  ${schools.map(sc => `<div class="school"><h3>${esc(sc)}</h3><span class="note">${list.filter(c => c.school === sc).length} lớp</span></div>
  <div class="grid">${list.filter(c => c.school === sc).map(c => { const r = rate(c); return `<button class="card click" data-c="${c.id}"><div class="row"><span class="tag">${esc(c.level)}</span><span class="note">${esc(c.term)}</span></div><h3 style="margin-top:10px">${esc(c.name)}</h3><div class="note">Mã tham gia <b>${esc(c.join_code)}</b> · ${joined(c).length}/${c.students.length} đã vào cổng</div><div class="row" style="margin-top:10px"><span class="note">Nộp review</span><span class="sp"><b>${r}%</b></span></div><div class="bar"><i style="width:${r}%"></i></div></button>`; }).join('')}</div>`).join('')}`;
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { ui.cls = b.dataset.c; ui.tab = 'feed'; render(); scrollTo(0, 0); });
  $('newC').onclick = () => classDlg(); $('toFan').onclick = fanDlg;
  $('arc').onclick = () => { ui.archived = !ui.archived; render(); };
}

function tClass(c) {
  hero(esc(c.name), `${esc(c.school)} · ${esc(c.level)} · ${esc(c.term)}${c.code ? ' · Mã lớp ' + esc(c.code) : ''}`,
    [[c.join_code, 'mã tham gia cho người học'], [joined(c).length + '/' + c.students.length, 'đã vào cổng'], [rate(c) + '%', 'nộp review']]);
  const tabs = [['feed', 'Bảng tin'], ['sess', 'Buổi học'], ['att', 'Điểm danh'], ['stu', 'Danh sách lớp'], ['rev', 'Review'], ['fan', 'Fanpage']];
  $('app').innerHTML = `<div class="row"><button class="sm" id="back">← Tất cả lớp</button><span class="sp"></span><button class="sm" id="edC">Sửa thông tin lớp</button><button class="sm" id="arcC">${c.archived ? 'Mở lại lớp' : 'Lưu trữ lớp'}</button><button class="sm" id="share">Gửi link mời lớp</button></div>
  <div class="tabs" role="tablist">${tabs.map(t => `<button role="tab" aria-selected="${ui.tab === t[0]}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div id="pane"></div>`;
  $('back').onclick = () => { ui.cls = null; render(); };
  $('share').onclick = () => inviteDlg(c);
  $('edC').onclick = () => classDlg(c);
  $('arcC').onclick = () => act(() => q(sb.from('classes').update({archived: !c.archived}).eq('id', c.id)), c.archived ? 'Đã mở lại lớp' : 'Đã lưu trữ lớp');
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { ui.tab = b.dataset.t; tClass(c); });
  ({feed: () => feed(c), sess: () => tSess(c), stu: () => tStu(c), att: () => tAtt(c), rev: () => tRev(c), fan: () => tFan(c)})[ui.tab]();
}

function feed(c) {
  const ps = db.posts.filter(p => p.class_id === c.id).sort((a, b) => (b.pinned - a.pinned) || a.created_at.localeCompare(b.created_at));
  $('pane').innerHTML = `<p class="note">Thay cho nhóm chat lớp: thông báo của thầy được tô vàng, tin ghim luôn nằm trên cùng.</p>
  <div class="feed">${ps.map(p => `<div class="msg ${p.is_teacher ? 't' : ''} ${p.pinned ? 'pin' : ''}"><div class="row"><span class="who">${esc(p.author_name)}</span><span class="when">${fmtT(p.created_at)}${p.pinned ? ' · Đã ghim' : ''}</span>${isTeacher ? `<span class="sp"></span><button class="sm" data-pin="${p.id}">${p.pinned ? 'Bỏ ghim' : 'Ghim'}</button>${p.is_teacher ? `<button class="sm" data-fp="${p.id}">Lên Fanpage</button>` : ''}<button class="sm" data-del="${p.id}" aria-label="Xoá tin">Xoá</button>` : ''}</div>${p.text ? `<div style="white-space:pre-wrap">${esc(p.text)}</div>` : ''}${(p.images || []).length ? `<div class="pics">${p.images.map(x => imgUrl[x] ? `<a href="${esc(imgUrl[x])}" target="_blank" rel="noopener"><img src="${esc(imgUrl[x])}" alt="Ảnh thông báo" loading="lazy"></a>` : '<span class="note">Ảnh đang tải…</span>').join('')}</div>` : ''}</div>`).join('') || '<div class="empty">Chưa có tin nào.</div>'}</div>
  <form class="compose" id="cf"><div style="flex:1"><textarea id="ct" placeholder="${isTeacher ? 'Viết thông báo cho cả lớp… (có thể dán ảnh vào đây)' : 'Hỏi thầy hoặc trao đổi với lớp…'}" aria-label="Nội dung tin"></textarea><div class="pics pend" id="pv"></div></div>
  ${isTeacher ? '<label class="pick" title="Đính kèm ảnh"><input type="file" id="cimg" accept="image/*" multiple hidden><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/></svg>Ảnh</label>' : ''}<button class="pri" id="csend">Gửi</button></form>`;
  const showPend = () => { const pv = $('pv'); if (!pv) return; pv.innerHTML = pending.map((f, i) => `<span class="pp"><img src="${f.url}" alt="Ảnh sẽ gửi"><button type="button" data-rmp="${i}" aria-label="Bỏ ảnh">×</button></span>`).join(''); pv.querySelectorAll('[data-rmp]').forEach(b => b.onclick = () => { URL.revokeObjectURL(pending[+b.dataset.rmp].url); pending.splice(+b.dataset.rmp, 1); showPend(); }); };
  const addFiles = fl => { [...fl].filter(f => /^image\//.test(f.type)).slice(0, 10 - pending.length).forEach(f => pending.push({file: f, url: URL.createObjectURL(f)})); showPend(); };
  if (isTeacher) {
    $('cimg').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
    $('ct').addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); addFiles(fs); } });
    $('cf').addEventListener('dragover', e => e.preventDefault());
    $('cf').addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });
  }
  showPend();
  $('cf').onsubmit = async e => {
    e.preventDefault(); const v = $('ct').value.trim(); if (!v && !pending.length) return;
    const btn = $('csend'); btn.disabled = true; btn.textContent = pending.length ? 'Đang tải ảnh…' : 'Đang gửi…';
    try {
      const images = [];
      for (const pf of pending) {
        const b = await shrink(pf.file), path = c.id + '/' + rid() + '.' + extOf(b);
        const {error} = await sb.storage.from('post-images').upload(path, b, {contentType: b.type || 'image/jpeg'});
        if (error) throw error;
        images.push(path);
      }
      await q(sb.from('posts').insert({class_id: c.id, text: v, author_name: '-', images}));
      pending.forEach(pf => URL.revokeObjectURL(pf.url)); pending = [];
      await load(); render();
    } catch (err) { toast('Không gửi được: ' + (err.message || err)); btn.disabled = false; btn.textContent = 'Gửi'; }
  };
  document.querySelectorAll('[data-pin]').forEach(b => b.onclick = () => { const p = db.posts.find(x => x.id === b.dataset.pin); act(() => q(sb.from('posts').update({pinned: !p.pinned}).eq('id', p.id))); });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => confirmDlg('Xoá tin này?', () => act(async () => { const p = db.posts.find(x => x.id === b.dataset.del); await q(sb.from('posts').delete().eq('id', p.id)); if ((p.images || []).length) await sb.storage.from('post-images').remove(p.images); }, 'Đã xoá')));
  document.querySelectorAll('[data-fp]').forEach(b => b.onclick = () => { const p = db.posts.find(x => x.id === b.dataset.fp); act(() => q(sb.from('fan_items').insert({class_id: c.id, kind: 'Thông báo', text: p.text, images: p.images || []})), 'Đã thêm vào hàng chờ Fanpage'); });
}

function tSess(c) {
  const ss = sessOf(c.id), nj = joined(c).length;
  $('pane').innerHTML = `<div class="row"><p class="note" style="margin:0">Mỗi buổi gắn link tài liệu và ô nộp review. Đổi thứ tự bằng nút ▲ ▼ hoặc kéo thả buổi học.</p><span class="sp"></span>${ss.length > 1 ? '<button class="sm" id="byDate">Sắp theo ngày học</button>' : ''}<button class="pri sm" id="newS">+ Thêm buổi học</button></div>
  ${ss.map((s, i) => { const n = db.reviews.filter(r => r.session_id === s.id).length; return `<div class="sess" draggable="true" data-drag="${s.id}"><div class="n">${s.no}<small>${fmtD(s.date)}</small><div class="mv"><button class="sm" data-up="${s.id}" aria-label="Chuyển buổi ${s.no} lên trên" ${i === 0 ? 'disabled' : ''}>▲</button><button class="sm" data-down="${s.id}" aria-label="Chuyển buổi ${s.no} xuống dưới" ${i === ss.length - 1 ? 'disabled' : ''}>▼</button></div></div><div><div class="row"><h3>${esc(s.title)}</h3><span class="sp"></span><span class="tag ${s.review_open ? 'y' : ''}">${s.review_open ? 'Đang nhận review' : 'Chưa mở review'}</span></div>
  <div class="links">${(s.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</div>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}
  <div class="row" style="margin-top:8px"><span class="note">${db.att.filter(a => a.session_id === s.id && present(a)).length}/${c.students.length} có mặt · ${n}/${nj} đã nộp review</span><span class="sp"></span><button class="sm ${s.checkin_open ? 'y' : ''}" data-att="${s.id}">${s.checkin_open ? 'Đang điểm danh' : 'Điểm danh'}</button><button class="sm" data-tog="${s.id}">${s.review_open ? 'Đóng review' : 'Mở review'}</button><button class="sm" data-ed="${s.id}">Sửa</button></div></div></div>`; }).join('') || '<div class="empty">Chưa có buổi học nào.</div>'}`;
  $('newS').onclick = () => sessDlg(c);
  document.querySelectorAll('[data-tog]').forEach(b => b.onclick = () => { const s = db.sessions.find(x => x.id === b.dataset.tog); act(() => q(sb.from('sessions').update({review_open: !s.review_open}).eq('id', s.id))); });
  document.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => sessDlg(c, db.sessions.find(x => x.id === b.dataset.ed)));
  document.querySelectorAll('[data-att]').forEach(b => b.onclick = () => attDlg(c, db.sessions.find(x => x.id === b.dataset.att)));
  const ids = ss.map(s => s.id);
  const move = (id, to) => { const o = ids.filter(x => x !== id); o.splice(Math.max(0, Math.min(o.length, to)), 0, id); reorder(c, o); };
  document.querySelectorAll('[data-up]').forEach(b => b.onclick = () => move(b.dataset.up, ids.indexOf(b.dataset.up) - 1));
  document.querySelectorAll('[data-down]').forEach(b => b.onclick = () => move(b.dataset.down, ids.indexOf(b.dataset.down) + 1));
  if ($('byDate')) $('byDate').onclick = () => reorder(c, ss.slice().sort((a, b) => a.date.localeCompare(b.date) || a.no - b.no).map(s => s.id), 'Đã sắp theo ngày học');
  let dragId = null;
  document.querySelectorAll('[data-drag]').forEach(el => {
    el.addEventListener('dragstart', e => { dragId = el.dataset.drag; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
    el.addEventListener('dragend', () => { el.classList.remove('dragging'); document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); });
    el.addEventListener('dragover', e => { if (dragId && dragId !== el.dataset.drag) { e.preventDefault(); el.classList.add('drop'); } });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', e => { e.preventDefault(); if (!dragId || dragId === el.dataset.drag) return; const from = ids.indexOf(dragId), to = ids.indexOf(el.dataset.drag); move(dragId, from < to ? to : to); dragId = null; });
  });
}
async function reorder(c, order, msg) {
  const ch = order.map((id, i) => ({id, no: i + 1})).filter(x => db.sessions.find(s => s.id === x.id)?.no !== x.no);
  if (!ch.length) return;
  ch.forEach(x => { db.sessions.find(s => s.id === x.id).no = x.no; });
  tClass(c);
  await act(() => Promise.all(ch.map(x => q(sb.from('sessions').update({no: x.no}).eq('id', x.id)))), msg || 'Đã đổi thứ tự buổi học');
}

/* ---------- Điểm danh ---------- */
function attDlg(c, s) {
  const cur = Object.fromEntries(db.att.filter(a => a.session_id === s.id).map(a => [a.student_id, a.status]));
  const code = db.codes.find(k => k.session_id === s.id)?.code;
  dlg(`<form><h2>Điểm danh buổi ${s.no}</h2><p class="note">${esc(s.title)} · ${fmtD(s.date)}</p>
  <div class="card" style="margin:12px 0">${s.checkin_open ? `<div class="row"><div><div class="note">Mã điểm danh, chiếu lên màn hình lớp</div><div style="font-size:44px;font-weight:800;letter-spacing:.12em;line-height:1.1">${esc(code || '')}</div></div><span class="sp"></span><button type="button" class="sm" id="ckOff">Đóng điểm danh</button></div><p class="note">Người học mở cổng, bấm "Điểm danh" ở buổi này và nhập mã. Danh sách dưới tự cập nhật khi thầy mở lại hộp này.</p>` : `<div class="row"><span class="note">Cho người học tự điểm danh bằng mã thầy chiếu trên lớp.</span><span class="sp"></span><button type="button" class="y sm" id="ckOn">Mở điểm danh bằng mã</button></div>`}</div>
  <div class="row"><b>${c.students.length} người học</b><span class="sp"></span><button type="button" class="sm" id="allP">Chưa điểm danh → Có mặt</button><button type="button" class="sm" id="allA">Chưa điểm danh → Vắng</button></div>
  <div class="scroll" style="max-height:46vh;overflow-y:auto;margin-top:8px"><table><tbody>${c.students.map(st => `<tr><td>${esc(st.name)}<div class="note">${esc(st.mssv)}</div></td><td style="width:170px"><select data-st="${st.id}" aria-label="Trạng thái ${esc(st.name)}"><option value="">Chưa điểm danh</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${cur[st.id] === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>
  <div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Lưu điểm danh</button></div></form>`, () => {
    const rows = [...document.querySelectorAll('[data-st]')].filter(x => x.value && x.value !== cur[x.dataset.st]).map(x => ({session_id: s.id, student_id: x.dataset.st, class_id: c.id, status: x.value, self_checkin: false, at: new Date().toISOString()}));
    const cleared = [...document.querySelectorAll('[data-st]')].filter(x => !x.value && cur[x.dataset.st]).map(x => x.dataset.st);
    act(async () => {
      if (rows.length) await q(sb.from('attendance').upsert(rows));
      if (cleared.length) await q(sb.from('attendance').delete().eq('session_id', s.id).in('student_id', cleared));
    }, 'Đã lưu điểm danh');
  });
  const fill = v => document.querySelectorAll('[data-st]').forEach(x => { if (!x.value) x.value = v; });
  $('allP').onclick = () => fill('present'); $('allA').onclick = () => fill('absent');
  const reopen = async () => { await load(); render(); attDlg(c, db.sessions.find(x => x.id === s.id)); };
  if ($('ckOn')) $('ckOn').onclick = async () => {
    const k = Array.from({length: 4}, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
    await q(sb.from('checkin_codes').upsert({session_id: s.id, code: k}));
    await q(sb.from('sessions').update({checkin_open: true}).eq('id', s.id)); reopen();
  };
  if ($('ckOff')) $('ckOff').onclick = async () => { await q(sb.from('sessions').update({checkin_open: false}).eq('id', s.id)); reopen(); };
}

function tAtt(c) {
  const ss = sessOf(c.id);
  const cell = (st, s) => db.att.find(a => a.session_id === s.id && a.student_id === st.id);
  const rowsTxt = [['Mã SV', 'Họ tên', ...ss.map(s => 'Buổi ' + s.no + ' (' + fmtD(s.date) + ')'), 'Có mặt', 'Vắng']].concat(c.students.map(st => { const cs = ss.map(s => cell(st, s)); return [st.mssv, st.name, ...cs.map(a => a ? ST[a.status][0] : ''), cs.filter(present).length, cs.filter(a => a && a.status === 'absent').length]; }));
  $('pane').innerHTML = `<div class="row"><p class="note" style="margin:0">C có mặt · T đi trễ · P vắng có phép · V vắng. Bấm "Điểm danh" ở tab Buổi học để điểm danh từng buổi.</p><span class="sp"></span><button class="y sm" id="cpAtt">Sao chép sang Excel</button></div>
  ${ss.length && c.students.length ? `<div class="scroll" style="margin-top:12px"><table><thead><tr><th>Họ tên</th>${ss.map(s => `<th style="text-align:center">B${s.no}<div>${fmtD(s.date)}</div></th>`).join('')}<th>Có mặt</th></tr></thead><tbody>
  ${c.students.map(st => { const cs = ss.map(s => cell(st, s)); const p = cs.filter(present).length; return `<tr><td style="white-space:nowrap">${esc(st.name)}<div class="note">${esc(st.mssv)}</div></td>${cs.map(a => `<td style="text-align:center" class="${a ? ST[a.status][2] : ''}" title="${a ? ST[a.status][0] : 'Chưa điểm danh'}">${a ? ST[a.status][1] : '·'}</td>`).join('')}<td><b>${p}/${ss.length}</b></td></tr>`; }).join('')}
  </tbody></table></div>` : '<div class="empty" style="margin-top:12px">Cần có danh sách lớp và ít nhất một buổi học.</div>'}`;
  $('cpAtt').onclick = () => copy(rowsTxt.map(r => r.join('\t')).join('\n'));
}

function tStu(c) {
  $('pane').innerHTML = `<div class="two"><div>
  <div class="row"><h3>${c.students.length} người học</h3><span class="sp"></span>${c.students.length ? '<button class="sm" id="rmAll">Xoá tất cả thành viên</button>' : ''}</div><p class="note">Ai chưa vào cổng sẽ hiện "Chưa vào". Gửi họ link mời và mã <b>${esc(c.join_code)}</b>. Người học quên mật khẩu: bấm "Cấp lại mật khẩu" rồi gửi mật khẩu tạm cho bạn đó.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Mã SV</th><th>Họ tên</th><th>Trạng thái</th><th>Review</th><th></th></tr></thead><tbody>
  ${c.students.map(s => `<tr><td>${esc(s.mssv)}</td><td>${esc(s.name)}</td><td class="${s.user_id ? 'ok' : 'bad'}">${s.user_id ? 'Đã vào' : 'Chưa vào'}</td><td>${db.reviews.filter(r => r.student_id === s.id).length}</td><td>${s.user_id ? `<button class="sm" data-pwr="${s.id}">Cấp lại mật khẩu</button><button class="sm" data-reset="${s.id}" title="Gỡ tài khoản đang gắn để bạn này vào lớp bằng tài khoản khác">Mở lại</button>` : `<button class="sm" data-rm="${s.id}">Xoá</button>`}</td></tr>`).join('')}
  </tbody></table></div></div>
  <div class="card"><h3>Nhập danh sách lớp</h3><p class="note">Dán thẳng từ Excel: mỗi dòng một người, cột Mã SV, Họ tên, (Email nếu có), cách nhau bằng Tab hoặc dấu phẩy. Người trùng mã sẽ được bỏ qua.</p>
  <form id="imp"><label for="impT">Danh sách</label><textarea id="impT" style="min-height:160px" placeholder="31221020001	Nguyễn Văn A&#10;31221020002	Trần Thị B"></textarea><div class="acts"><button class="pri">Thêm vào lớp</button></div></form></div></div>`;
  $('imp').onsubmit = e => {
    e.preventDefault();
    const rows = $('impT').value.split(/\n/).map(l => l.split(/\t|,|;/).map(x => x.trim())).filter(r => r[0] && r[1]).map(([mssv, name, email]) => ({class_id: c.id, mssv, name, email: email && email.includes('@') ? email : ''}));
    const fresh = rows.filter((r, i) => !c.students.some(s => s.mssv === r.mssv) && rows.findIndex(x => x.mssv === r.mssv) === i);
    if (!fresh.length) return toast('Không có người học mới');
    act(() => q(sb.from('students').insert(fresh)), 'Đã thêm ' + fresh.length + ' người học');
  };
  document.querySelectorAll('[data-pwr]').forEach(b => b.onclick = () => { const st = c.students.find(x => x.id === b.dataset.pwr); confirmDlg(`Cấp mật khẩu tạm mới cho ${st.name} (${st.mssv})? Mật khẩu cũ của bạn này sẽ không dùng được nữa.`, async () => {
    const {data, error} = await sb.rpc('teacher_reset_password', {p_student: st.id});
    if (error) return toast(error.message);
    const msg = `Chào ${st.name}, mật khẩu tạm để vào cổng lớp học là: ${data}\nĐăng nhập tại ${location.origin + location.pathname} bằng email của bạn, rồi bấm "Đổi mật khẩu" ở góc trên để đặt mật khẩu mới.`;
    setTimeout(() => { dlg(`<form><h2>Mật khẩu tạm của ${esc(st.name)}</h2><div style="font-size:34px;font-weight:800;letter-spacing:.1em">${esc(data)}</div><p class="note">Gửi tin nhắn dưới đây cho bạn ấy. Mật khẩu này chỉ hiện một lần.</p><textarea id="pwm" readonly style="min-height:110px">${esc(msg)}</textarea><div class="acts"><button type="button" data-x>Đóng</button><button class="pri">Sao chép tin nhắn</button></div></form>`, async () => { try { await navigator.clipboard.writeText(msg); toast('Đã sao chép'); } catch (e) { $('pwm').select(); return false; } }); }, 50);
  }); });
  document.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => confirmDlg('Mở lại để người học này vào lớp bằng tài khoản mới?', () => act(() => q(sb.from('students').update({user_id: null, joined_at: null}).eq('id', b.dataset.reset)), 'Đã mở lại')));
  if ($('rmAll')) $('rmAll').onclick = () => {
    const na = db.att.filter(a => a.class_id === c.id).length, nr = db.reviews.filter(r => r.class_id === c.id).length;
    dlg(`<form><h2>Xoá tất cả ${c.students.length} thành viên của lớp?</h2><p>Danh sách lớp sẽ trống. ${na || nr ? `<b>${na} lượt điểm danh và ${nr} review</b> của lớp cũng bị xoá theo, không khôi phục được.` : 'Lớp chưa có điểm danh hay review nào.'} Bảng tin, buổi học và tài liệu vẫn giữ nguyên.</p>
    <label for="rmc">Gõ <b>XOA</b> để xác nhận</label><input id="rmc" autocomplete="off"><p class="err" id="rme"></p>
    <div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Xoá tất cả</button></div></form>`, () => {
      if ($('rmc').value.trim().toUpperCase() !== 'XOA') { $('rme').textContent = 'Hãy gõ XOA để xác nhận.'; return false; }
      act(() => q(sb.from('students').delete().eq('class_id', c.id)), 'Đã xoá tất cả thành viên');
    });
  };
  document.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => confirmDlg('Xoá người này khỏi danh sách lớp?', () => act(() => q(sb.from('students').delete().eq('id', b.dataset.rm)), 'Đã xoá')));
}

function tRev(c) {
  const open = sessOf(c.id).filter(s => db.reviews.some(r => r.session_id === s.id));
  $('pane').innerHTML = open.length ? open.map(s => {
    const rs = db.reviews.filter(r => r.session_id === s.id);
    const miss = joined(c).filter(st => !rs.some(r => r.student_id === st.id));
    const avg = (rs.reduce((a, r) => a + r.stars, 0) / rs.length).toFixed(1);
    return `<div class="card" style="margin-bottom:14px"><div class="row"><h3>Buổi ${s.no}: ${esc(s.title)}</h3><span class="sp"></span><span class="tag y">${avg} ★</span><span class="tag">${rs.length} bài</span></div>
    ${miss.length ? `<p class="note">Chưa nộp: ${miss.map(m => esc(m.name)).join(', ')}</p>` : '<p class="note ok">Mọi người đã vào cổng đều đã nộp.</p>'}
    <div class="feed">${rs.map(r => `<div class="msg"><div class="row"><span class="who">${esc(stuName(c, r.student_id))}</span><span class="when">${'★'.repeat(r.stars)} · ${fmtT(r.created_at)}</span><span class="sp"></span>${r.share ? `<button class="sm" data-fr="${r.id}">${r.featured ? 'Đã chọn ✓' : 'Chọn lên Fanpage'}</button>` : '<span class="note">Không chia sẻ công khai</span>'}</div><div style="white-space:pre-wrap"><b>Điều học được:</b> ${esc(r.learned)}</div>${r.question ? `<div style="white-space:pre-wrap"><b>Câu hỏi:</b> ${esc(r.question)}</div>` : ''}${fileLinks(r)}</div>`).join('')}</div></div>`;
  }).join('') : '<div class="empty">Chưa có review nào.</div>';
  document.querySelectorAll('[data-fr]').forEach(b => b.onclick = () => {
    const r = db.reviews.find(x => x.id === b.dataset.fr); if (r.featured) return;
    const s = db.sessions.find(x => x.id === r.session_id);
    const first = stuName(c, r.student_id).trim().split(/\s+/).pop();
    act(async () => {
      await q(sb.from('reviews').update({featured: true}).eq('id', r.id));
      await q(sb.from('fan_items').insert({class_id: c.id, kind: 'Cảm nhận người học', text: `"${r.learned}" (${first}, buổi ${s.no})`}));
    }, 'Đã thêm vào hàng chờ Fanpage');
  });
}

function fanPost(c, items) {
  const qv = items.filter(i => i.kind === 'Cảm nhận người học'), a = items.filter(i => i.kind !== 'Cảm nhận người học');
  return `📚 ${c.name} · ${c.school}\n\n${a.map(i => i.text).join('\n\n')}${a.length && qv.length ? '\n\n' : ''}${qv.length ? 'Các bạn chia sẻ sau buổi học:\n' + qv.map(i => '• ' + i.text).join('\n') : ''}\n\n${CFG.FANPAGE_TAG || ''} #${c.school.replace(/\s/g, '')}`;
}
function tFan(c) {
  const items = db.fan.filter(f => f.class_id === c.id), pics = [...new Set(items.flatMap(i => i.images || []))];
  const fb = !!CFG.FB_APP_ID;
  $('pane').innerHTML = `<p class="note">Chỉ những review người học đã tích "Đồng ý chia sẻ" mới chọn được. Thầy sửa bài nếu cần, rồi ${fb ? 'bấm <b>Đăng thẳng lên Fanpage</b>' : 'bấm Sao chép và dán lên Fanpage'}.</p>
  ${items.length ? `<textarea id="pt" style="min-height:240px" aria-label="Bài đăng Fanpage">${esc(fanPost(c, items))}</textarea>
  ${pics.length ? `<div class="pics">${pics.map(x => imgUrl[x] ? `<img src="${esc(imgUrl[x])}" alt="Ảnh sẽ đăng">` : '').join('')}</div><p class="note">${pics.length} ảnh sẽ được đăng kèm.</p>` : ''}
  <div class="acts"><button class="sm" id="clr">Xoá hàng chờ</button><button class="sm" id="cp">Sao chép bài đăng</button>${fb ? '<button class="y" id="fbgo">Đăng thẳng lên Fanpage</button>' : ''}</div><p class="note" id="fbst"></p>` : '<div class="empty">Chưa chọn hoạt động nào. Vào tab Review hoặc Bảng tin để chọn.</div>'}`;
  if (items.length) {
    $('cp').onclick = () => copy($('pt').value);
    $('clr').onclick = () => confirmDlg('Xoá hàng chờ Fanpage của lớp này?', () => act(() => q(sb.from('fan_items').delete().eq('class_id', c.id)), 'Đã xoá hàng chờ'));
    if (fb) $('fbgo').onclick = () => fbPublish(c, $('pt').value, pics);
  }
}

/* ---------- Đăng Fanpage qua Facebook (khoá Trang chỉ nằm tạm trong trình duyệt của thầy) ---------- */
let fbReady = null;
function loadFB() {
  return fbReady ||= new Promise((ok, no) => {
    window.fbAsyncInit = () => { FB.init({appId: CFG.FB_APP_ID, version: 'v26.0', xfbml: false}); ok(); };
    const sc = document.createElement('script'); sc.src = 'https://connect.facebook.net/vi_VN/sdk.js'; sc.async = true;
    sc.onerror = () => { fbReady = null; no(new Error('Không tải được Facebook. Kiểm tra trình chặn quảng cáo.')); };
    document.head.appendChild(sc);
  });
}
const fbApi = (path, method = 'get', params = {}) => new Promise((ok, no) => FB.api(path, method, params, r => (!r || r.error) ? no(new Error(r?.error?.message || 'Facebook báo lỗi')) : ok(r)));
const fbLogin = () => new Promise((ok, no) => FB.login(r => r.authResponse ? ok(r.authResponse) : no(new Error('Thầy chưa cho phép đăng nhập Facebook')), CFG.FB_CONFIG_ID ? {config_id: CFG.FB_CONFIG_ID} : {scope: 'pages_show_list,pages_read_engagement,pages_manage_posts', return_scopes: true}));
async function fbPublish(c, message, pics) {
  const st = m => { $('fbst').textContent = m; }, btn = $('fbgo');
  btn.disabled = true;
  try {
    st('Đang kết nối Facebook…'); await loadFB(); await fbLogin();
    const pages = (await fbApi('/me/accounts', 'get', {fields: 'id,name,access_token', limit: 100})).data || [];
    if (!pages.length) throw new Error('Không thấy Trang nào. Khi Facebook hỏi, thầy chọn Trang cộng đồng và cho phép đăng bài.');
    let page = pages.find(p => p.id === (CFG.FB_PAGE_ID || localStorage.getItem('fbPage'))) || (pages.length === 1 ? pages[0] : null);
    if (!page) page = await pickPage(pages);
    if (!page) { st(''); btn.disabled = false; return; }
    localStorage.setItem('fbPage', page.id);
    const tk = page.access_token, media = [];
    for (let i = 0; i < pics.length; i++) {
      st(`Đang tải ảnh ${i + 1}/${pics.length} lên Facebook…`);
      if (!imgUrl[pics[i]]) continue;
      const r = await fbApi('/' + page.id + '/photos', 'post', {url: imgUrl[pics[i]], published: false, access_token: tk});
      media.push({media_fbid: r.id});
    }
    st('Đang đăng bài lên ' + page.name + '…');
    const post = await fbApi('/' + page.id + '/feed', 'post', {message, access_token: tk, ...(media.length ? {attached_media: JSON.stringify(media)} : {})});
    await q(sb.from('fan_items').delete().eq('class_id', c.id));
    const link = 'https://www.facebook.com/' + post.id;
    await load(); render();
    dlg(`<div class="in"><h2>Đã đăng lên ${esc(page.name)}</h2><p>Bài viết đã lên Fanpage và hàng chờ của lớp đã được xoá.</p><div class="acts"><button type="button" data-x>Đóng</button><a class="btn y" href="${esc(link)}" target="_blank" rel="noopener">Xem bài trên Facebook</a></div></div>`);
  } catch (e) { st('Chưa đăng được: ' + e.message); btn.disabled = false; }
}
function pickPage(pages) {
  return new Promise(ok => {
    dlg(`<form><h2>Đăng lên Trang nào?</h2>${pages.map((p, i) => `<label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="radio" name="pg" value="${i}" ${i === 0 ? 'checked' : ''} style="width:22px;min-height:22px"> ${esc(p.name)}</label>`).join('')}<div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Đăng lên Trang này</button></div></form>`, fd => { ok(pages[+fd.get('pg')]); });
    $('dlg').addEventListener('close', () => ok(null), {once: true});
  });
}

/* ---------- Hộp thoại ---------- */
function dlg(html, onsubmit) {
  const d = $('dlg'); d.innerHTML = html; d.showModal();
  const f = d.querySelector('form');
  if (f) f.onsubmit = async e => { e.preventDefault(); const r = await onsubmit(new FormData(f)); if (r !== false) d.close(); };
  d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => d.close());
}
function confirmDlg(msg, yes) { dlg(`<form><h2>${esc(msg)}</h2><div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Đồng ý</button></div></form>`, () => { yes(); }); }

function classDlg(ec) {
  const lv = ['Đại học', 'Lớp 10', 'Lớp 11', 'Lớp 12', 'Sau đại học'];
  if (ec && ec.level && !lv.includes(ec.level)) lv.push(ec.level);
  dlg(`<form><h2>${ec ? 'Sửa thông tin lớp' : 'Tạo lớp mới'}</h2><label for="f1">Tên môn / lớp</label><input id="f1" name="name" required value="${esc(ec?.name || '')}">
  <label for="f2">Trường</label><input id="f2" name="school" list="schools" required value="${esc(ec ? ec.school : 'UEH')}"><datalist id="schools">${[...new Set(db.classes.map(c => c.school))].map(s => `<option value="${esc(s)}">`).join('')}</datalist>
  <div class="two"><div><label for="f3">Cấp học</label><select id="f3" name="level">${lv.map(x => `<option${ec?.level === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div><div><label for="f4">Học kỳ</label><input id="f4" name="term" placeholder="HK2 2026-2027" value="${esc(ec?.term || '')}"></div></div>
  <label for="f5">Mã lớp học phần</label><input id="f5" name="code" value="${esc(ec?.code || '')}">
  ${ec ? `<p class="note">Mã tham gia cho người học vẫn giữ là <b>${esc(ec.join_code)}</b>.</p>` : ''}
  <p class="err" id="cerr"></p><div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">${ec ? 'Lưu thay đổi' : 'Tạo lớp'}</button></div></form>`, async fd => {
    if (ec) {
      const {error} = await sb.from('classes').update({name: String(fd.get('name')).trim(), school: String(fd.get('school')).trim(), level: fd.get('level'), term: String(fd.get('term')).trim(), code: String(fd.get('code')).trim()}).eq('id', ec.id);
      if (error) { $('cerr').textContent = error.message; return false; }
      await load(); render(); toast('Đã lưu thông tin lớp'); return;
    }
    let c = null;
    for (let i = 0; i < 4 && !c; i++) {
      const {data, error} = await sb.from('classes').insert({name: fd.get('name'), school: fd.get('school').trim(), level: fd.get('level'), term: fd.get('term'), code: fd.get('code'), join_code: joinCode()}).select().single();
      if (error && error.code !== '23505') { $('cerr').textContent = error.message; return false; }
      c = data;
    }
    await q(sb.from('sessions').insert({class_id: c.id, no: 1, title: 'Giới thiệu môn học', date: today(), links: [{label: 'Bài giảng buổi 1', url: TL}]}));
    await q(sb.from('posts').insert({class_id: c.id, text: 'Chào mừng các bạn đến với lớp ' + c.name + '! Mọi thông báo, tài liệu và review của lớp đều ở đây.', pinned: true, author_name: '-'}));
    ui.cls = c.id; ui.tab = 'stu'; await load(); render(); toast('Đã tạo lớp, mã tham gia ' + c.join_code);
  });
}
function sessDlg(c, s) {
  const ss = sessOf(c.id), nx = (ss.at(-1)?.no || 0) + 1;
  const e = s || {no: nx, title: '', date: today(), links: [{label: 'Bài giảng buổi ' + nx, url: TL}], note: ''};
  dlg(`<form><h2>${s ? 'Sửa' : 'Thêm'} buổi ${e.no}</h2><label for="s1">Chủ đề</label><input id="s1" name="title" required value="${esc(e.title)}">
  <label for="s2">Ngày học</label><input id="s2" name="date" type="date" value="${esc(e.date)}">
  <label for="s3">Tài liệu (mỗi dòng: Tên | đường link)</label><textarea id="s3" name="links">${esc((e.links || []).map(l => l.label + ' | ' + l.url).join('\n'))}</textarea>
  <label for="s4">Dặn dò</label><input id="s4" name="note" value="${esc(e.note)}">
  <div class="acts">${s ? '<button type="button" id="delS" style="margin-inline-end:auto">Xoá buổi này</button>' : ''}<button type="button" data-x>Huỷ</button><button class="pri">Lưu</button></div></form>`, fd => {
    const links = fd.get('links').split('\n').map(l => l.split('|').map(x => x.trim())).filter(x => x[1] && /^https?:\/\//.test(x[1])).map(([label, url]) => ({label: label || url, url}));
    const row = {title: fd.get('title'), date: fd.get('date') || today(), links, note: fd.get('note')};
    act(() => s ? q(sb.from('sessions').update(row).eq('id', s.id)) : q(sb.from('sessions').insert({...row, class_id: c.id, no: e.no})), 'Đã lưu buổi học');
  });
  if (s) $('delS').onclick = () => {
    const na = db.att.filter(a => a.session_id === s.id).length, nr = db.reviews.filter(r => r.session_id === s.id).length;
    confirmDlg(`Xoá buổi ${s.no} "${s.title}"?${na || nr ? ` Điểm danh (${na}) và review (${nr}) của buổi này cũng bị xoá, không khôi phục được.` : ''}`, () => act(async () => {
      await q(sb.from('sessions').delete().eq('id', s.id));
      const rest = sessOf(c.id).filter(x => x.id !== s.id);
      await Promise.all(rest.map((x, i) => x.no !== i + 1 ? q(sb.from('sessions').update({no: i + 1}).eq('id', x.id)) : null));
    }, 'Đã xoá buổi học'));
  };
}
function inviteDlg(c) {
  const link = location.origin + location.pathname;
  const t = `Chào các bạn lớp ${c.name}!\nTừ nay mọi thông báo, tài liệu và review của lớp đều ở cổng học tập của thầy.\n1. Mở ${link}\n2. Chọn "Tạo tài khoản người học" (email + mật khẩu).\n3. Bấm "Vào lớp", nhập mã lớp ${c.join_code} và mã số sinh viên của mình.\nHẹn gặp các bạn trên lớp!`;
  dlg(`<div class="in"><h2>Gửi link mời lớp</h2><p class="note">Gửi một lần qua email trường hoặc kênh lớp hiện có. Sau đó mọi việc diễn ra trên cổng.</p><div class="post" id="iv">${esc(t)}</div><div class="acts"><button type="button" data-x>Đóng</button><button class="y" id="cpi">Sao chép</button></div></div>`);
  $('cpi').onclick = () => copy($('iv').textContent);
}
function fanDlg() {
  const by = db.classes.filter(c => db.fan.some(f => f.class_id === c.id));
  dlg(`<div class="in"><h2>Hàng chờ Fanpage</h2>${by.length ? by.map(c => `<h3 style="margin-top:14px">${esc(c.name)}</h3><div class="post">${esc(fanPost(c, db.fan.filter(f => f.class_id === c.id)))}</div>`).join('') : '<p class="note">Chưa có gì. Vào từng lớp, tab Review để chọn cảm nhận hay.</p>'}<div class="acts"><button type="button" data-x>Đóng</button>${by.length ? '<button class="y" id="cpa">Sao chép tất cả</button>' : ''}</div></div>`);
  if (by.length) $('cpa').onclick = () => copy(by.map(c => fanPost(c, db.fan.filter(f => f.class_id === c.id))).join('\n\n———\n\n'));
}

/* ================= NGƯỜI HỌC ================= */
function student() {
  const mine = db.classes.filter(c => !c.archived);
  const sel = $('myCls');
  if (!mine.length) {
    sel.style.display = 'none';
    hero('Chào bạn!', 'Nhập mã lớp thầy gửi và mã số sinh viên để vào lớp.', [[0, 'lớp đã vào'], ['', ''], ['', '']]);
    $('hero').querySelector('.kpis').remove();
    $('app').innerHTML = '<div class="card auth" id="jbox"></div>'; joinForm($('jbox')); return;
  }
  if (!mine.some(c => c.id === ui.scls)) ui.scls = mine[0].id;
  sel.style.display = mine.length > 1 ? '' : 'none';
  sel.innerHTML = mine.map(c => `<option value="${c.id}">${esc(c.name)} · ${esc(c.school)}</option>`).join(''); sel.value = ui.scls;
  sel.onchange = () => { ui.scls = sel.value; render(); };
  const c = cls(ui.scls), me = c.students[0], ss = sessOf(c.id);
  const my = db.reviews.filter(r => r.class_id === c.id);
  const due = ss.filter(s => s.review_open && !my.some(r => r.session_id === s.id));
  hero(`Chào ${esc(me.name.trim().split(/\s+/).pop())}`, `${esc(c.name)} · ${esc(c.school)}. Tài liệu, thông báo, hỏi thầy và nộp review: tất cả ở đây.`, [[due.length, 'review cần nộp'], [db.att.filter(a => a.class_id === c.id && present(a)).length + '/' + ss.filter(s => s.date <= today()).length, 'buổi có mặt'], [my.length, 'review đã nộp']]);
  if (!['feed', 'sess', 'mine'].includes(ui.tab)) ui.tab = 'sess';
  const tabs = [['sess', 'Buổi học'], ['feed', 'Bảng tin lớp'], ['mine', 'Review của tôi']];
  $('app').innerHTML = `<div class="row"><span class="tag">${esc(c.level)}</span><span class="note">Mã SV ${esc(me.mssv)}</span><span class="sp"></span><button class="sm" id="join">Vào lớp khác</button></div>
  <div class="tabs" role="tablist">${tabs.map(t => `<button role="tab" aria-selected="${ui.tab === t[0]}" data-t="${t[0]}">${t[1]}</button>`).join('')}</div><div id="pane"></div>`;
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { ui.tab = b.dataset.t; render(); });
  $('join').onclick = () => { dlg('<div class="in" id="jd"></div>'); joinForm($('jd'), true); };
  if (ui.tab === 'feed') return feed(c);
  if (ui.tab === 'mine') {
    $('pane').innerHTML = my.length ? `<div class="feed">${my.map(r => { const s = db.sessions.find(x => x.id === r.session_id); return `<div class="msg"><div class="row"><span class="who">Buổi ${s?.no}: ${esc(s?.title)}</span><span class="when">${'★'.repeat(r.stars)} · ${fmtT(r.created_at)}${r.featured ? ' · Được thầy chọn lên Fanpage' : ''}</span></div><div style="white-space:pre-wrap">${esc(r.learned)}</div>${r.question ? `<div class="note">Câu hỏi: ${esc(r.question)}</div>` : ''}${fileLinks(r)}</div>`; }).join('')}</div>` : '<div class="empty">Bạn chưa nộp review nào.</div>';
    return;
  }
  const t = today();
  $('pane').innerHTML = ss.slice().reverse().map(s => { const r = my.find(x => x.session_id === s.id); return `<div class="sess"><div class="n">${s.no}<small>${fmtD(s.date)}</small></div><div><div class="row"><h3>${esc(s.title)}</h3><span class="sp"></span>${s.date > t ? '<span class="tag">Sắp học</span>' : ''}</div>
  <div class="links">${(s.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</div>${s.note ? `<div class="note">${esc(s.note)}</div>` : ''}
  <div class="row" style="margin-top:8px">${(() => { const a = db.att.find(x => x.session_id === s.id); return a && !(s.checkin_open && a.status === 'absent') ? `<span class="${ST[a.status][2]}">${ST[a.status][0]}</span>` : s.checkin_open ? `<button class="pri sm" data-ck="${s.id}">Điểm danh</button>` : ''; })()}${r ? '<span class="ok">✓ Đã nộp review</span>' : s.review_open ? `<button class="y sm" data-rv="${s.id}">Viết review buổi ${s.no}</button>` : '<span class="note">Review chưa mở</span>'}</div></div></div>`; }).join('') || '<div class="empty">Thầy chưa thêm buổi học nào.</div>';
  document.querySelectorAll('[data-rv]').forEach(b => b.onclick = () => revDlg(db.sessions.find(x => x.id === b.dataset.rv)));
  document.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => ckDlg(db.sessions.find(x => x.id === b.dataset.ck)));
}
function ckDlg(s) {
  dlg(`<form><h2>Điểm danh buổi ${s.no}</h2><label for="k1">Mã điểm danh trên màn hình lớp</label><input id="k1" name="k" required autocomplete="off" style="text-transform:uppercase;font-size:28px;letter-spacing:.15em"><p class="err" id="kerr"></p><div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Điểm danh</button></div></form>`, async fd => {
    const {error} = await sb.rpc('self_checkin', {p_session: s.id, p_code: fd.get('k')});
    if (error) { $('kerr').textContent = error.message; return false; }
    await load(); render(); toast('Đã điểm danh, chào mừng bạn đến lớp!');
  });
}
function revDlg(s) {
  let st = 5;
  dlg(`<form><h2>Review buổi ${s.no}</h2><p class="note">${esc(s.title)}. Viết ngay tại đây${CFG.DRIVE_UPLOAD_URL ? ', có thể đính kèm file bài làm' : ''}.</p>
  <label for="r1">Điều bạn học được hôm nay</label><textarea id="r1" name="learned" required></textarea>
  <label for="r2">Câu hỏi hoặc điều còn chưa rõ (không bắt buộc)</label><textarea id="r2" name="question" style="min-height:60px"></textarea>
  <label>Mức độ hữu ích của buổi học</label><div class="stars">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-s="${i}" aria-label="${i} sao" aria-pressed="true">★</button>`).join('')}</div>
  ${CFG.DRIVE_UPLOAD_URL ? '<label for="rf">File đính kèm (không bắt buộc, tối đa 5 file, mỗi file 20 MB)</label><input id="rf" type="file" multiple><div class="note" id="rfl"></div>' : ''}
  <label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" name="share" style="width:22px;min-height:22px"> Đồng ý để thầy trích cảm nhận này (chỉ ghi tên, không ghi họ) lên Fanpage cộng đồng</label>
  <p class="err" id="rerr"></p><div class="acts"><button type="button" data-x>Huỷ</button><button class="pri">Nộp review</button></div></form>`, async fd => {
    const fl = $('rf') ? [...$('rf').files] : [];
    if (fl.length > 5) { $('rerr').textContent = 'Tối đa 5 file.'; return false; }
    const big = fl.find(f => f.size > 20 * 1024 * 1024); if (big) { $('rerr').textContent = `File "${big.name}" lớn hơn 20 MB.`; return false; }
    const sbtn = $('dlg').querySelector('button.pri'); sbtn.disabled = true;
    const files = [];
    try {
      for (let i = 0; i < fl.length; i++) { sbtn.textContent = `Đang tải file ${i + 1}/${fl.length}…`; files.push(await driveUpload(s, fl[i])); }
    } catch (e) { $('rerr').textContent = 'Chưa tải được file: ' + e.message; sbtn.disabled = false; sbtn.textContent = 'Nộp review'; return false; }
    sbtn.textContent = 'Đang nộp…';
    const {error} = await sb.from('reviews').insert({session_id: s.id, class_id: s.class_id, student_id: cls(s.class_id).students[0].id, learned: fd.get('learned'), question: fd.get('question') || '', stars: st, share: !!fd.get('share'), ...(files.length ? {files} : {})});
    sbtn.disabled = false; sbtn.textContent = 'Nộp review';
    if (error) { $('rerr').textContent = error.code === '23505' ? 'Bạn đã nộp review buổi này rồi.' : error.message; return false; }
    await load(); render(); toast('Đã nộp review, cảm ơn bạn!');
  });
  document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { st = +b.dataset.s; document.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.s <= st)); });
}
const fileLinks = r => (r.files || []).length ? `<div class="links">${r.files.map(f => `<a href="${esc(f.url)}" target="_blank" rel="noopener">Tệp: ${esc(f.name)}</a>`).join('')}</div>` : '';
async function driveUpload(s, file) {
  const data = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = () => no(new Error('Không đọc được file')); fr.readAsDataURL(file); });
  const token = (await sb.auth.getSession()).data.session?.access_token;
  const r = await fetch(CFG.DRIVE_UPLOAD_URL, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({token, session_id: s.id, name: file.name, type: file.type, data})});
  const j = await r.json().catch(() => ({ok: false, error: 'Máy chủ lưu file không trả lời'}));
  if (!j.ok) throw new Error(j.error || 'Lỗi không rõ');
  return {name: file.name, url: j.url, id: j.id, size: j.size};
}
function joinForm(box, inDlg) {
  box.innerHTML = `<form id="jf"><h2>Vào lớp</h2><p class="note">Nhập mã lớp thầy gửi và mã số sinh viên / học sinh của bạn.</p><label for="j1">Mã lớp</label><input id="j1" required autocomplete="off" style="text-transform:uppercase"><label for="j2">Mã số sinh viên</label><input id="j2" required>
  <p class="err" id="je"></p><div class="acts">${inDlg ? '<button type="button" data-x>Huỷ</button>' : ''}<button class="pri">Vào lớp</button></div></form>`;
  box.querySelectorAll('[data-x]').forEach(b => b.onclick = () => $('dlg').close());
  $('jf').onsubmit = async e => {
    e.preventDefault();
    const {data, error} = await sb.rpc('join_class', {p_join: $('j1').value, p_mssv: $('j2').value});
    if (error) { $('je').textContent = error.message; return; }
    if (inDlg) $('dlg').close();
    ui.scls = data; ui.tab = 'sess'; await load(); render(); toast('Đã vào lớp ' + (cls(data)?.name || ''));
  };
}
}
