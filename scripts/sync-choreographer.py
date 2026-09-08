"""Copy an explicit v2 research source into the public static application.

Run with --source RESEARCH_ROOT --report-dir LOCAL_PROCESS_DIRECTORY.
Research files, personal projects, desktop binaries and tests are never published.
"""
from pathlib import Path
from urllib.parse import urlsplit, unquote
from datetime import datetime, timezone
import argparse, hashlib, json, re

parser = argparse.ArgumentParser()
parser.add_argument('--source', type=Path, required=True)
parser.add_argument('--report-dir', type=Path, required=True)
args = parser.parse_args()
source = args.source.resolve()
site = Path(__file__).resolve().parents[1]
app = site / 'choreographer'
stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S_%fZ')
report_dir = args.report_dir.resolve() / ('static-bundle_' + stamp)
report_dir.mkdir(parents=True, exist_ok=False)
app.mkdir(exist_ok=True)
digest = lambda b: hashlib.sha256(b).hexdigest()
report = {'version':'2.2.0', 'created_at_utc':stamp, 'files':[], 'guide_links_removed':[], 'network_used':False}

def emit(src, relative, value=None):
    original = src.read_bytes()
    value = original if value is None else value
    target = app / relative
    assert target.resolve().is_relative_to(app.resolve())
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists():
        backup = report_dir / 'before' / relative
        backup.parent.mkdir(parents=True, exist_ok=True)
        backup.write_bytes(target.read_bytes())
    target.write_bytes(value)
    report['files'].append({'path':relative, 'bytes':len(value), 'sha256':digest(value),
                            'source':src.relative_to(source).as_posix(), 'source_sha256':digest(original),
                            'web_adaptation':value != original})

v2 = source / 'codebase/v2'
index = (v2 / 'index.html').read_text(encoding='utf-8-sig')
old = "function userGuideHref(){return (location.pathname.includes('/app/src/ui/')?'../../../devdocs/':'')+'../devdocs/UI02_字素编舞器使用说明书_v1.23.html';}"
assert old in index
index = index.replace(old, "function userGuideHref(){return '使用说明.html';}")
description = '<meta name="description" content="字素编舞器：三轴感觉字素编舞系统。浏览字库与球体，编写舞谱，查看数值监控并使用智能续写。">'
index = index.replace('</head>', description + '\n</head>', 1)
emit(v2 / 'index.html', 'index.html', index.encode('utf-8'))
for folder in ['core','config','ui']:
    for file in sorted((v2 / folder).iterdir()):
        if file.is_file() and file.suffix in {'.js','.css'}:
            assert not file.is_symlink()
            emit(file, folder + '/' + file.name)

legacy = source / 'codebase/devdocs/UI02_字素编舞器使用说明书_v1.23.html'
mapping = {(v2/'index.html').resolve():'index.html', (v2/'使用说明.html').resolve():'使用说明.html', legacy.resolve():'基础操作说明.html',
           (source/'codebase/devdocs/UI01_字素编舞器全UI原型_v1.9.8.html').resolve():'index.html'}
for src, filename in [(v2/'使用说明.html','使用说明.html'), (legacy,'基础操作说明.html')]:
    html = src.read_text(encoding='utf-8-sig')
    def anchor(match):
        href, label = match.group(1), match.group(2)
        url = urlsplit(href)
        if url.scheme or url.netloc or href.startswith('#'):
            return match.group(0)
        resolved = (src.parent / unquote(url.path)).resolve()
        if resolved in mapping:
            fragment = ('#' + url.fragment) if url.fragment else ''
            return '<a href="' + mapping[resolved] + fragment + '">' + label + '</a>'
        report['guide_links_removed'].append({'guide':filename,'href':href})
        return '<span>' + label + '</span>'
    html = re.sub(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>([\s\S]*?)</a>', anchor, html)
    if src == legacy:
        notice = '<aside style="padding:16px;border:1px solid #adb7a4;margin:20px 0">这是保留的 v1.23 基础操作说明。文中的研发与发布状态属于历史记录；现行网页版已升级为 v2.2.0，监控、续写、复盘及工程操作以<a href="使用说明.html">现行使用说明</a>为准。<a href="index.html">打开字素编舞器</a> · <a href="../">作品索引</a></aside>'
    else:
        notice = '<aside style="padding:16px;border:1px solid #adb7a4;margin:20px 0">网页版 v2.2.0 可直接在线使用，无需安装。使用工程导出文件保存作品；浏览器本机恢复不是云同步。默认数学单核无需 API，个人 API 服务需允许 https://rcswex.github.io 的跨域请求。本文同时记录桌面操作，原生保存窗口仅适用于 EXE。<a href="index.html">打开字素编舞器</a> · <a href="基础操作说明.html">基础操作</a> · <a href="../">作品索引</a></aside>'
        html = html.replace('浏览器版解压研究包后双击“启动编舞器.cmd”（需Python 3），也可用已有静态服务打开codebase/v2/index.html。网站尚未部署。', '网页版直接通过本网站打开，无需安装；研究包中的本机入口仍可另行使用。')
        html = html.replace('及上述本地服务；不要误开旧v1.9.8文件检查新功能。', '直接在线使用；历史基础操作说明中的旧版本状态不代表当前功能。')
        html = html.replace('网站没有部署。', '网页版发布于 https://rcswex.github.io/choreographer/。')
        assert '网站尚未部署' not in html and '网站没有部署' not in html
    html = re.sub(r'(<main\b[^>]*>)', lambda m:m.group(1)+notice, html, count=1)
    assert notice in html
    emit(src, filename, html.encode('utf-8'))

expected = {row['path'] for row in report['files']}
actual = {file.relative_to(app).as_posix() for file in app.rglob('*') if file.is_file()}
assert actual == expected, 'Unexpected public application files; review before publishing'
assert len(expected) == 32, f'Unexpected bundle size: {len(expected)} files'
assert all('platform/' not in p and 'tests/' not in p for p in expected)
report['status'] = 'PASS'
report['total_bytes'] = sum(row['bytes'] for row in report['files'])
(report_dir/'bundle.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'status':'PASS','files':len(expected),'bytes':report['total_bytes'],'report':str(report_dir/'bundle.json')},ensure_ascii=False))
