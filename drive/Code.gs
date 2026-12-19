/**
 * Nhận file review của người học và lưu vào Google Drive của thầy.
 * Triển khai: Deploy > New deployment > Web app, Execute as: Me, Who has access: Anyone.
 *
 * An toàn: mỗi lần nộp, script hỏi Supabase bằng chính phiên đăng nhập của người học
 * (hàm review_upload_info). Người lạ không có phiên hợp lệ thì không lưu được file.
 */
const SUPABASE_URL = 'https://cvikwvhodpkagojfsjno.supabase.co';
const SUPABASE_KEY = 'sb_publishable_VYQWsJiSqGfxWVaC-6NdrA_jP7QD5ZQ'; // khoá công khai
const ROOT_FOLDER = 'Lớp học thầy Nam - Review';
const MAX_BYTES = 20 * 1024 * 1024;

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const info = whoIs_(req.token, req.session_id);
    const bytes = Utilities.base64Decode(req.data);
    if (bytes.length > MAX_BYTES) throw new Error('File lớn hơn 20 MB');
    const safe = s => String(s || '').replace(/[\\/:*?"<>|#%]+/g, ' ').trim().slice(0, 120);
    const folder = sub_(sub_(sub_(root_(), safe(info.school)), safe(info.class_name + (info.term ? ' - ' + info.term : ''))), 'Buổi ' + info.session_no);
    const name = safe(info.mssv + ' - ' + info.name + ' - ' + req.name);
    const file = folder.createFile(Utilities.newBlob(bytes, req.type || 'application/octet-stream', name));
    file.setDescription('Review buổi ' + info.session_no + ': ' + info.session_title);
    return json_({ok: true, id: file.getId(), name: req.name, url: file.getUrl(), size: bytes.length});
  } catch (err) {
    return json_({ok: false, error: String(err.message || err)});
  }
}

function doGet() { return json_({ok: true, service: 'review-upload'}); }

function whoIs_(token, sessionId) {
  if (!token || !sessionId) throw new Error('Thiếu thông tin đăng nhập');
  const r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/review_upload_info', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {apikey: SUPABASE_KEY, Authorization: 'Bearer ' + token},
    payload: JSON.stringify({p_session: sessionId})
  });
  const body = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200) throw new Error(body.message || 'Không xác minh được người học');
  return body;
}
function root_() { const it = DriveApp.getFoldersByName(ROOT_FOLDER); return it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_FOLDER); }
function sub_(parent, name) { const it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
