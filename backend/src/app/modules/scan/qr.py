"""Содержимое QR-кода партии: `WMS:BATCH:<id партии>`.

Префикс отличает наши коды от чужих QR (ссылок, визиток), а id делает код короче и устойчивее
к распознаванию, чем полный номер партии.
"""

import re

PREFIX = "WMS:BATCH:"
_PATTERN = re.compile(r"WMS:BATCH:(\d{1,18})", re.IGNORECASE)


def batch_qr_payload(batch_id: int) -> str:
    return f"{PREFIX}{batch_id}"


def parse_batch_qr(code: str) -> int | None:
    """id партии из строки QR-кода или None, если это не наш код партии."""
    match = _PATTERN.fullmatch(code)
    return int(match.group(1)) if match else None
