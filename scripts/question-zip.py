import base64
import io
import json
from pathlib import PurePosixPath
import re
import stat
import sys
from xml.etree import ElementTree
import zipfile


LIMIT = 16 * 1024 * 1024
GUIDE_IMAGE_EXTENSIONS = {".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif"}
SVG_NAMESPACE = "{http://www.w3.org/2000/svg}"
SVG_ELEMENTS = set("svg g defs symbol use title desc rect circle ellipse line polyline polygon path text tspan marker clipPath mask linearGradient radialGradient stop pattern".split())
SVG_ATTRIBUTES = set("id class viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points fill fill-opacity fill-rule stroke stroke-opacity stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity transform marker-start marker-mid marker-end markerWidth markerHeight markerUnits refX refY orient font-family font-size font-weight font-style text-anchor dominant-baseline dy dx stop-color stop-opacity offset clip-path clip-rule clipPathUnits mask maskUnits preserveAspectRatio gradientUnits gradientTransform spreadMethod fx fy patternUnits patternTransform href".split())


def static_svg(data):
    text = data.decode("utf-8-sig")
    if re.search(r"<!\s*(?:DOCTYPE|ENTITY)|<\?(?!xml\s)", text, re.IGNORECASE):
        raise ValueError("SVG 包含外部声明")
    root = ElementTree.fromstring(text)
    if root.tag != SVG_NAMESPACE + "svg":
        raise ValueError("SVG 缺少有效根节点")
    for element in root.iter():
        if not element.tag.startswith(SVG_NAMESPACE) or element.tag[len(SVG_NAMESPACE):] not in SVG_ELEMENTS:
            raise ValueError("SVG 只允许静态图形与文字")
        for name, value in element.attrib.items():
            if name == "{http://www.w3.org/1999/xlink}href":
                name = "href"
            fragment = re.fullmatch(r"#[\w.:-]+", value)
            if name not in SVG_ATTRIBUTES or (name == "href" and not fragment):
                raise ValueError("SVG 包含非静态属性")
            if re.search(r"url\s*\(", value, re.IGNORECASE) and not re.fullmatch(r"url\(\s*#[\w.:-]+\s*\)", value):
                raise ValueError("SVG 包含外部资源引用")
            if name in {"fill", "stroke", "clip-path", "mask", "marker-start", "marker-mid", "marker-end"} and "\\" in value:
                raise ValueError("SVG 包含转义资源引用")
    return data


def image_data(extension, data):
    if extension == ".svg":
        return static_svg(data)
    signatures = {
        ".png": (b"\x89PNG\r\n\x1a\n",), ".jpg": (b"\xff\xd8\xff",), ".jpeg": (b"\xff\xd8\xff",),
        ".gif": (b"GIF87a", b"GIF89a"),
    }
    if extension == ".webp":
        valid = data.startswith(b"RIFF") and data[8:12] == b"WEBP"
    elif extension == ".avif":
        brands = {data[i:i + 4] for i in range(8, 64, 4)}
        valid = data[4:8] == b"ftyp" and bool(brands & {b"avif", b"avis"})
    else:
        valid = data.startswith(signatures[extension])
    if not valid:
        raise ValueError("图片内容与扩展名不一致")
    return data


def read_package(raw):
    entries = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        members = archive.infolist()
        if len(members) > 128 or sum(member.file_size for member in members) > LIMIT:
            raise ValueError("ZIP 解压后最多支持 128 项、16 MB")
        for member in members:
            name = member.filename
            path = PurePosixPath(name)
            if not path.parts or path.is_absolute() or ".." in path.parts or "\\" in name or ":" in name or stat.S_ISLNK(member.external_attr >> 16):
                raise ValueError("ZIP 包含不安全的文件路径")
            if member.is_dir() or any(part.startswith(".") or part == "__MACOSX" for part in path.parts):
                continue
            extension = path.suffix.lower()
            if extension not in GUIDE_IMAGE_EXTENSIONS | {".md", ".py"}:
                continue
            key = path.as_posix()
            if key in entries or member.file_size > (1024 * 1024 if extension in {".md", ".py", ".svg"} else 8 * 1024 * 1024):
                raise ValueError("ZIP 存在重复文件或单个文件过大")
            with archive.open(member) as stream:
                data = stream.read(member.file_size + 1)
            if len(data) != member.file_size:
                raise ValueError("ZIP 文件大小校验失败")
            entries[key] = data.decode("utf-8-sig") if extension in {".md", ".py"} else base64.b64encode(image_data(extension, data)).decode("ascii")
    return entries


try:
    data = sys.stdin.buffer.read(LIMIT + 1)
    if len(data) > LIMIT:
        raise ValueError("ZIP 文件过大")
    print(json.dumps({"entries": read_package(data)}, ensure_ascii=False))
except (ValueError, RuntimeError, NotImplementedError, zipfile.BadZipFile, ElementTree.ParseError) as error:
    print(json.dumps({"message": "无法读取 ZIP。" + str(error)}, ensure_ascii=False))
