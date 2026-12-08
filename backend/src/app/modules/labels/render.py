"""Рисование этикеток в SVG: штрихкод EAN-13, QR-код и подписи.

Размер этикетки 60×40 мм, координаты внутри SVG в «точках» viewBox 240×160 (4 точки на миллиметр),
поэтому при печати 1:1 модуль EAN-13 получается 0,5 мм: это комфортно для любого сканера.
"""

import re
import textwrap
from datetime import date
from xml.sax.saxutils import escape

import segno

from app.modules.catalog.barcode import is_valid_ean13

WIDTH_MM = 60
HEIGHT_MM = 40
VIEW_W = 240
VIEW_H = 160
FONT = "Arial, Helvetica, sans-serif"

# Кодировки цифр EAN-13: набор L для левой половины (набор G — его зеркало, набор R — инверсия L)
_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011",
      "0110111", "0001011"]  # fmt: skip
_R = ["".join("1" if bit == "0" else "0" for bit in code) for code in _L]
_G = [code[::-1] for code in _R]
# По первой цифре определяется, какими наборами кодируются цифры 2-7
_PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG",
           "LGLGGL", "LGGLGL"]  # fmt: skip

_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


def ean13_modules(code: str) -> str:
    """95 модулей EAN-13 строкой из «1» (чёрный) и «0» (белый)."""
    if not is_valid_ean13(code):
        raise ValueError("нужен корректный EAN-13")
    parity = _PARITY[int(code[0])]
    left = "".join(
        (_L if kind == "L" else _G)[int(digit)]
        for kind, digit in zip(parity, code[1:7], strict=True)
    )
    right = "".join(_R[int(digit)] for digit in code[7:])
    return f"101{left}01010{right}101"


def qr_matrix(text: str) -> list[list[bool]]:
    """Матрица QR-кода (True — тёмный модуль) со средним уровнем коррекции ошибок."""
    qr = segno.make(text, error="m", micro=False)
    return [[bool(cell) for cell in row] for row in qr.matrix]


def _clean(text: str) -> str:
    return _CONTROL.sub(" ", text).strip()


def _lines(text: str, width: int, max_lines: int) -> list[str]:
    wrapped = textwrap.wrap(
        _clean(text), width=width, max_lines=max_lines, placeholder="…", break_long_words=True
    )
    return wrapped or [""]


def _text(x: float, y: float, content: str, size: int, *, bold: bool = False, anchor: str = "start",
          mono: bool = False) -> str:  # fmt: skip
    family = "Menlo, Consolas, monospace" if mono else FONT
    weight = ' font-weight="700"' if bold else ""
    return (
        f'<text x="{x:g}" y="{y:g}" font-family="{family}" font-size="{size}"'
        f'{weight} text-anchor="{anchor}">{escape(content)}</text>'
    )


def _qr_path(matrix: list[list[bool]], x: float, y: float, size: float, border: int = 2) -> str:
    """Тёмные модули QR-кода одним path (горизонтальные серии склеены), с тихой зоной вокруг."""
    count = len(matrix)
    unit = size / (count + 2 * border)
    parts = []
    for row_index, row in enumerate(matrix):
        col = 0
        while col < count:
            if not row[col]:
                col += 1
                continue
            start = col
            while col < count and row[col]:
                col += 1
            parts.append(
                f"M{x + (start + border) * unit:.3f} {y + (row_index + border) * unit:.3f}"
                f"h{(col - start) * unit:.3f}v{unit:.3f}h-{(col - start) * unit:.3f}z"
            )
    return (
        f'<rect x="{x:g}" y="{y:g}" width="{size:g}" height="{size:g}" fill="#fff"/>'
        f'<path d="{"".join(parts)}" fill="#000" shape-rendering="crispEdges"/>'
    )


def _svg(body: str, title: str) -> str:
    label = escape(title, {'"': "&quot;"})
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH_MM}mm" height="{HEIGHT_MM}mm" '
        f'viewBox="0 0 {VIEW_W} {VIEW_H}" role="img" aria-label="{label}">'
        f'<rect width="{VIEW_W}" height="{VIEW_H}" fill="#fff"/>{body}</svg>'
    )


def _ean13_block(code: str, top: float, height: float) -> str:
    """Штрихи EAN-13 по центру, под ними цифры в привычной группировке 1 + 6 + 6."""
    module = 2
    left = (VIEW_W - 95 * module) / 2
    modules = ean13_modules(code)
    guard_extra = 8
    parts = []
    index = 0
    while index < len(modules):
        if modules[index] != "1":
            index += 1
            continue
        start = index
        while index < len(modules) and modules[index] == "1":
            index += 1
        # Крайние и центральные ограничители чуть длиннее остальных штрихов
        is_guard = start < 3 or 45 <= start < 50 or start >= 92
        bar_height = height + (guard_extra if is_guard else 0)
        parts.append(
            f"M{left + start * module:g} {top:g}h{(index - start) * module:g}v{bar_height:g}"
            f"h-{(index - start) * module:g}z"
        )
    bars = f'<path d="{"".join(parts)}" fill="#000" shape-rendering="crispEdges"/>'
    baseline = top + height + guard_extra + 14
    digits = (
        _text(left - 6, baseline, code[0], 14, anchor="middle", mono=True)
        # Левая группа цифр занимает модули 3-44, правая 50-91: подписываем по центру каждой
        + _text(left + 24 * module, baseline, code[1:7], 14, anchor="middle", mono=True)
        + _text(left + 71 * module, baseline, code[7:], 14, anchor="middle", mono=True)
    )
    return bars + digits


def product_label_svg(*, name: str, sku: str, barcode: str) -> str:
    """Этикетка товара: название, артикул и штрихкод. Не-EAN коды рисуются QR-кодом."""
    body = "".join(
        _text(12, 24 + index * 18, line, 15, bold=True)
        for index, line in enumerate(_lines(name, 28, 2))
    )
    body += _text(12, 64, f"Арт. {_clean(sku)}", 12)
    if is_valid_ean13(barcode):
        body += _ean13_block(barcode, top=74, height=52)
    else:
        body += _qr_path(qr_matrix(barcode), 12, 70, 84, border=1)
        body += "".join(
            _text(112, 92 + index * 16, line, 12, mono=True)
            for index, line in enumerate(_lines(barcode, 15, 4))
        )
    return _svg(body, f"Этикетка товара {_clean(name)}")


def batch_label_svg(
    *, payload: str, batch_no: str, name: str, sku: str, expires_at: date | None
) -> str:
    """Этикетка партии: QR-код слева; справа номер партии, товар, артикул и срок годности."""
    body = _qr_path(qr_matrix(payload), 8, 28, 104, border=1)
    body += _text(120, 24, "Партия", 11)
    body += "".join(
        _text(120, 42 + index * 16, line, 14, bold=True)
        for index, line in enumerate(_lines(batch_no, 14, 2))
    )
    body += "".join(
        _text(120, 82 + index * 14, line, 12) for index, line in enumerate(_lines(name, 16, 3))
    )
    body += _text(120, 130, f"Арт. {_clean(sku)}", 11)
    expiry = f"Годен до {expires_at:%d.%m.%Y}" if expires_at else "Срок не ограничен"
    body += _text(120, 148, expiry, 12, bold=expires_at is not None)
    return _svg(body, f"Этикетка партии {_clean(batch_no)}")
