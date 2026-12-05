#!/usr/bin/env python3
"""이미지 메타데이터 싹 지우기.

지우는 것
  - EXIF / XMP / ICC / PNG 텍스트(NovelAI 프롬프트, Software 등) / DPI
  - NovelAI 'stealth' 메타데이터 (투명도 채널 맨 끝 비트에 숨겨진 프롬프트)
  - JPEG 은 회전 정보만 사진에 적용한 뒤 지움

사용법
  python3 tools/strip_meta.py 파일1 파일2 ...      # 그 자리에서 덮어씀
  python3 tools/strip_meta.py --check 파일...       # 검사만 (지우지 않음)
  python3 tools/strip_meta.py --webp 원본.png 결과.webp   # 깨끗한 WebP 로 변환
"""
import struct
import sys

import numpy as np
from PIL import Image, ImageOps

WEBP_Q = 86
STEALTH = (b"stealth_png", b"stealth_rgb")


def _lsb_head(arr, n=15):
    bits = (arr.T.flatten() & 1)[: n * 8]
    return bytes(int("".join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8))


def problems(path):
    out = []
    with open(path, "rb") as fh:
        data = fh.read()
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        i = 12
        while i + 8 <= len(data):
            name = data[i:i + 4]
            size = struct.unpack("<I", data[i + 4:i + 8])[0]
            if name in (b"EXIF", b"XMP ", b"ICCP"):
                out.append(name.decode().strip())
            i += 8 + size + (size & 1)
    im = Image.open(path)
    out += [k for k in im.info if k not in ("loop", "duration", "background", "transparency", "jfif", "jfif_version", "jfif_unit", "jfif_density", "progressive", "progression")]
    if im.format == "JPEG" and im.info.get("jfif_unit", 0) != 0:
        out.append("jfif_dpi")
    if im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info:
        a = np.array(im.convert("RGBA"))[:, :, 3]
        if _lsb_head(a).startswith(STEALTH):
            out.append("stealth(alpha)")
    rgb = np.array(im.convert("RGB"))
    for c in range(3):
        if _lsb_head(rgb[:, :, c]).startswith(STEALTH):
            out.append("stealth(rgb)")
            break
    return sorted(set(out))


def clean_image(path):
    im = Image.open(path)
    fmt = im.format
    if fmt == "JPEG":
        im = ImageOps.exif_transpose(im)
    has_alpha = im.mode in ("RGBA", "LA", "PA") or "transparency" in im.info
    im = im.convert("RGBA" if has_alpha else "RGB")
    arr = np.array(im)
    if has_alpha and _lsb_head(arr[:, :, 3]).startswith(STEALTH):
        a = arr[:, :, 3]
        # 거의 불투명(254~255)은 255로, 나머지는 맨 끝 비트 0 → 숨겨진 비트가 남지 않음
        arr[:, :, 3] = np.where(a >= 254, 255, a & 0xFE)
    if problems_rgb_stealth(arr):
        arr[:, :, :3] &= 0xFE
    return Image.fromarray(arr), fmt


def problems_rgb_stealth(arr):
    return any(_lsb_head(arr[:, :, c]).startswith(STEALTH) for c in range(3))


def strip_jpeg_lossless(path):
    """JPEG: 화질 손실 없이 APP1~APP15(EXIF·XMP·Photoshop 등)와 주석만 빼냄."""
    with open(path, "rb") as fh:
        d = fh.read()
    assert d[:2] == b"\xff\xd8"
    out, i = bytearray(d[:2]), 2
    while i < len(d):
        if d[i] != 0xFF:
            raise ValueError("JPEG 구조를 읽지 못함")
        m = d[i + 1]
        if m == 0xDA:  # 여기부터는 사진 데이터
            out += d[i:]
            break
        n = struct.unpack(">H", d[i + 2:i + 4])[0]
        seg = d[i:i + 2 + n]
        keep_adobe = m == 0xEE and seg[4:9] == b"Adobe"  # 색 해석에 필요해서 남김
        if keep_adobe or not (0xE1 <= m <= 0xEF or m == 0xFE):
            if m == 0xE0 and seg[4:9] == b"JFIF\x00":  # JFIF 는 기본값(72dpi)으로
                seg = seg[:4] + b"JFIF\x00" + seg[9:11] + b"\x00\x00\x01\x00\x01" + seg[16:]
            out += seg
        i += 2 + n
    with open(path, "wb") as fh:
        fh.write(out)


def save(im, dst, fmt):
    fmt = (fmt or "").upper()
    if dst.lower().endswith(".webp") or fmt == "WEBP":
        im.save(dst, "WEBP", quality=WEBP_Q, method=6, alpha_quality=100, exif=b"", icc_profile=None, xmp=b"")
    elif dst.lower().endswith((".jpg", ".jpeg")) or fmt == "JPEG":
        im.convert("RGB").save(dst, "JPEG", quality=92, optimize=True, progressive=True)
    else:
        im.save(dst, "PNG", optimize=True)


def main(argv):
    if not argv:
        print(__doc__)
        return 1
    if argv[0] == "--check":
        bad = 0
        for p in argv[1:]:
            pr = problems(p)
            bad += bool(pr)
            print(("✗ " if pr else "✓ ") + p + ("  " + ", ".join(pr) if pr else ""))
        return 1 if bad else 0
    if argv[0] == "--webp":
        im, _ = clean_image(argv[1])
        save(im, argv[2], "WEBP")
        print("✓", argv[2], problems(argv[2]) or "clean")
        return 0
    for p in argv:
        before = problems(p)
        if not before:
            print("✓", p, "(이미 깨끗함)")
            continue
        src = Image.open(p)
        if src.format == "JPEG" and src.getexif().get(0x0112, 1) == 1:
            strip_jpeg_lossless(p)
        else:
            im, fmt = clean_image(p)
            save(im, p, fmt)
        print("✓", p, "지움:", ", ".join(before), "→", problems(p) or "clean")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
