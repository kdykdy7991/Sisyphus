"""Run from repository root. All generated material stays outside the site."""
import base64, hashlib, os, shutil, subprocess, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

here=Path(__file__).resolve().parent
out=Path('local-test/steering')
def git_object(kind,data):
    return hashlib.sha1(kind+b' '+str(len(data)).encode()+b'\0'+data).digest()
def tree(folder):
    data=b''
    for p in sorted(folder.iterdir(),key=lambda p:p.name+('/' if p.is_dir() else '')):
        if p.is_symlink(): raise ValueError(p)
        mode,oid=(b'40000',tree(p)) if p.is_dir() else (b'100755' if os.access(p,os.X_OK) else b'100644',git_object(b'blob',p.read_bytes()))
        data+=mode+b' '+p.name.encode()+b'\0'+oid
    return git_object(b'tree',data)
if tree(here/'vendor/build-web-data-visualization').hex()!='bc053f29725f02c887a5a905a39824a41fb6a19b':
    sys.exit('Plugin tree differs from pinned snapshot')
def run(*args): subprocess.run(args,check=True)
run('node',here/'steering.mjs','--baseline')
run('node',here/'steering.mjs')
notes={
'turn':('一轮任务的层级','参考图放大 R3，当前图保留调用与结果。试绘沿用放大关系，单独列出客户端，避免把工具结果算作模型输出。'),
'loop':('正文和通知','参考图用实线和虚线区分两条路径，当前图标注了组件。试绘保留路径和方向，补上未抢占时如何取正文，省去内部类名。'),
'wire':('中断的终态','参考图突出中断区间，当前图还画出用户这一方。试绘聚焦连接两端，保留三种返回事件。要分析用户到客户端的路由，请对照上一图。'),
'history':('历史增加了什么','参考图的堆叠强调总量，当前图便于逐项核对。试绘把 538、539、540 放在两列之上。末行叉号表示参数没有延续到右列，追问独立加入。'),
'tools':('分派前后','参考图合并了阶段与实验。试绘遵循当前图注，左侧按阶段排序，右侧分别列出条件和结果。缓冲检查只适用于对应模式。'),
'running':('运行中的实例','参考稿见上一张下半部。保留当前三条生命线，用竖条连接执行与返回。两次调用共享一个实例，纵向间距仅表示顺序。'),
'timeline':('2.833 秒花在哪里','参考图强调总时长，当前图用条长比较分段。试绘保留双尺度，放大后按比例显示四段。45 毫秒在 360 像素图里只有约 5 像素宽，用外置编号定位。')}
archive=Path('private/Codex-Steering-图解版.zip')
for folder in ('current','reference'): (out/folder).mkdir(parents=True,exist_ok=True)
for key in notes:
    shutil.copyfile(Path('public/media/codex-steering')/(key+'.svg'),out/'current'/(key+'.svg'))
    if key!='running' and archive.exists():
        with zipfile.ZipFile(archive) as z:
            (out/'reference'/(key+'.svg')).write_bytes(z.read('media/codex-steering/'+key+'.svg'))
    f=out/'trial'/(key+'.svg')
    root=ET.parse(f).getroot()
    labels=list(root.findall('./{*}text'))
    if not labels or len({t.get('id') for t in labels if t.get('id')})!=len(labels): raise ValueError(f)
    if min(float(t.get('font-size')) for t in labels)*360/640<12: raise ValueError(f)
run(sys.executable,here/'render.py',*sorted((out/'trial').glob('*.svg')),out/'baseline/timeline.svg')
page="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Codex Steering · 七张图对照</title>
<style>
body{margin:auto;max-width:1800px;background:#f5f7fb;font:16px/1.7 system-ui;color:#142848;padding:3vw}
h1,h2{line-height:1.3}p{max-width:58em}small,b{color:#234eba}section{border-top:1px solid #c8d4e8;margin-top:32px;padding-top:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(345px,100%),1fr));gap:18px}
figure{margin:0}summary{cursor:pointer;font-weight:bold;padding:10px 0}
img{display:block;width:100%;max-width:640px;border-radius:12px;margin:12px auto;background:white}
nav{display:flex;gap:12px;flex-wrap:wrap}a{color:#204ab6}details[open] img{max-width:100%;width:640px}
.zoom{overflow:auto} .zoom img{min-width:640px}figcaption{font-weight:600}
</style><small>CODEX 0.180.0　/　SVG REVIEW　/　2026.12.30</small>
<h1>一次追问，七张技术图</h1>
<p>对照对象为本地《Codex-Steering-图解版》、文章当前工作副本和按 OpenAI 插件 0.1.21 指引手绘编排的 SVG。运行实验在参考稿中与工具阶段合并。所有图片均嵌在本页，展开可查看原尺寸试绘。</p>
<p><b>读图结论</b>　参考稿用形状和颜色突出重点，现稿保留更完整的执行条件。试绘用浅底讲结构，深底讲事件与时间，保留图注依赖的左右位置和线型。长协议名仍适合放大查看。</p>
<nav>"""
page+=''.join(f'<a href="#{k}">{i} {v[0]}</a>' for i,(k,v) in enumerate(notes.items(),1))+'</nav>'
def image(folder,key):
    p=out/folder/(key+'.svg')
    if not p.exists():return '本机没有该参考稿'
    data=base64.b64encode(p.read_bytes()).decode()
    return f'<img alt="{folder} · {notes[key][0]}" src="data:image/svg+xml;base64,{data}">'
for i,(key,(title,caption)) in enumerate(notes.items(),1):
    page+=f'<section id="{key}"><h2>0{i}　{title}</h2><p>{caption}</p><div class="grid">'
    for folder,label in [('reference','参考稿'),('current','当前图'),('trial','试绘')]:
        page+=f'<figure><figcaption>{label}</figcaption>'+image(folder,'tools' if folder=='reference' and key=='running' else key)+'</figure>'
    page+='</div><details><summary>查看 640 px 试绘</summary><div class="zoom">'+image('trial',key)+'</div></details></section>'
page+='<details><summary>首轮时间线实验 · 360 px</summary><p>采用桌面字号，缩小后标签约 6–7 px，且分段缺少明确的起点。二轮调整字号、区间编号和两端事件。</p><div style="max-width:360px">'+image('baseline','timeline')+'</div></details><p>本机已用 librsvg 检查试绘。浏览器字体替换和站内灯箱效果仍需复核。试绘未发布。</p></html>'
(out/'comparison.html').write_text(page)
print(out/'comparison.html')
