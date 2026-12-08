"""Штрихкоды товаров: проверка EAN-13, разбор кода из сканера, внутренние коды.

Штрихкод товара — либо настоящий EAN-13 (13 цифр с верной контрольной цифрой),
либо внутренний код произвольного вида (например, «SHELF-A12»), который не выглядит как EAN-13.
Если в коде ровно 13 цифр, он обязан быть корректным EAN-13: так опечатка при вводе не пройдёт.
"""

import re

# Диапазон 200-299 GS1 отдаёт под коды внутри одной организации, с настоящими EAN они не пересекутся
INTERNAL_PREFIX = "200"
MAX_PRODUCT_ID = 10**9 - 1

_EAN13_SHAPE = re.compile(r"\d{13}")


def ean13_check_digit(first_twelve: str) -> int:
    """Контрольная цифра EAN-13: нечётные позиции с весом 1, чётные с весом 3."""
    if len(first_twelve) != 12 or not first_twelve.isdigit():
        raise ValueError("для расчёта нужны 12 цифр")
    total = sum(int(digit) * (3 if index % 2 else 1) for index, digit in enumerate(first_twelve))
    return (10 - total % 10) % 10


def looks_like_ean13(code: str) -> bool:
    return _EAN13_SHAPE.fullmatch(code) is not None


def is_valid_ean13(code: str) -> bool:
    return looks_like_ean13(code) and ean13_check_digit(code[:12]) == int(code[12])


def internal_ean13(product_id: int) -> str:
    """Внутренний EAN-13 товара: префикс 200, id товара на 9 знаков и контрольная цифра."""
    if not 0 < product_id <= MAX_PRODUCT_ID:
        raise ValueError("id товара вне диапазона для внутреннего кода")
    body = f"{INTERNAL_PREFIX}{product_id:09d}"
    return f"{body}{ean13_check_digit(body)}"


def normalize_scanned(raw: str) -> str:
    """Убирает пробелы и перевод строки по краям: USB-сканер обычно добавляет Enter в конце."""
    return raw.strip()


def check_barcode(code: str) -> str:
    """Проверяет штрихкод и возвращает его же; для кривого EAN-13 бросает ValueError."""
    if looks_like_ean13(code) and not is_valid_ean13(code):
        raise ValueError("неверная контрольная цифра EAN-13")
    return code
