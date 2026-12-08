from typing import Literal

from pydantic import BaseModel

from app.modules.catalog.schemas import ProductRead
from app.modules.stock.schemas import BatchRead, StockLevel

ScanKind = Literal["product", "batch"]
MatchedBy = Literal["barcode", "sku", "batch_qr"]


class ScanResult(BaseModel):
    """Что нашлось по отсканированному коду."""

    code: str
    kind: ScanKind
    matched_by: MatchedBy
    product: ProductRead
    batch: BatchRead | None = None
    stock: StockLevel
    is_archived: bool
