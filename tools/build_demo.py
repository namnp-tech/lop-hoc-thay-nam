"""Ghép bản demo một file: demo/index.html = index.html + style.css + demo-backend.js + app.js"""
import pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
html = (R / 'index.html').read_text(encoding='utf-8')
bar = '''<div id="demobar" style="background:#ffd84a;color:#101418"><div class="wrap row" style="padding-block:8px;font-size:14px">
<b>Bản demo, dữ liệu mẫu</b><span>Xem như</span>
<button class="sm" id="dT">Giảng viên</button>
<select id="dS" aria-label="Xem như người học" style="width:auto;min-height:36px;font-size:14px"></select>
<button class="sm" id="dN">Người học mới (thử vào lớp)</button>
<span id="dK"></span><span class="sp"></span><button class="sm" id="dR">Làm lại dữ liệu mẫu</button></div></div>'''
ctl = '''<script>{const D=window.DEMO,$=i=>document.getElementById(i);
const fill=()=>{$('dS').innerHTML='<option value="">Người học…</option>'+D.learners().map(l=>`<option value="${l.uid}">${l.name.replace(/[<&]/g,'')} · ${l.cls.replace(/[<&]/g,'')}</option>`).join('');};
fill();$('dT').onclick=()=>D.as('gv');$('dS').onchange=e=>{if(e.target.value)D.as(e.target.value)};
$('dN').onclick=()=>{D.as(D.newLearner());};$('dR').onclick=()=>{D.reset();fill()};
setInterval(()=>{const k=D.peek();$('dK').textContent=k?'Mã điểm danh đang mở: '+k:'';},800);
document.addEventListener('click',()=>setTimeout(fill,300));}</script>'''
meta = '<meta name="claude:search" content="Bản demo cổng học tập một cửa cho giảng viên và người học: nhiều lớp ở nhiều trường, danh sách lớp, bảng tin, tài liệu từng buổi, điểm danh bằng mã, nộp review và chọn hoạt động đăng Fanpage. Giao diện trắng, chữ đậm, điểm nhấn vàng. Giống một hệ thống quản lý học tập (LMS) gọn nhẹ.">'
html = html.replace('</title>', '</title>\n' + meta)
html = html.replace('<link rel="stylesheet" href="style.css?v=4">', '<style>' + (R / 'style.css').read_text(encoding='utf-8') + '</style>')
html = html.replace('<body>', '<body>\n' + bar, 1)
html = re.sub(r'<script src="vendor/[^"]+"></script>\s*<script src="config.js[^"]*"></script>\s*<script src="app.js[^"]*"></script>',
              lambda m: '<script>' + (R / 'demo/demo-backend.js').read_text(encoding='utf-8') + '</script>\n<script>' + (R / 'app.js').read_text(encoding='utf-8') + '</script>\n' + ctl, html)
assert 'demo-backend' not in html and 'DEMO' in html
(R / 'demo/index.html').write_text(html, encoding='utf-8')
print('ok', len(html))
