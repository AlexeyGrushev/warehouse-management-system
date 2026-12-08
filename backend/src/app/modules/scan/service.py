from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFound
from app.modules.catalog.barcode import normalize_scanned
from app.modules.catalog.models import Product
from app.modules.scan import qr
from app.modules.scan.schemas import ScanResult
from app.modules.stock import service as stock_service
from app.modules.stock.models import Batch


def _result(
    session: Session, code: str, matched_by: str, product: Product, batch: Batch | None = None
) -> ScanResult:
    return ScanResult.model_validate(
        {
            "code": code,
            "kind": "batch" if batch is not None else "product",
            "matched_by": matched_by,
            "product": product,
            "batch": batch,
            "stock": stock_service.get_stock(session, product.id),
            "is_archived": not product.is_active,
        },
        from_attributes=True,
    )


def resolve(session: Session, raw_code: str) -> ScanResult:
    """Разбирает строку из сканера: QR партии, затем штрихкод товара, затем артикул.

    Архивные товары находятся тоже (с признаком is_archived): склад должен узнать товар
    даже после снятия с учёта, а решать, что с ним делать, должен интерфейс.
    """
    code = normalize_scanned(raw_code)

    batch_id = qr.parse_batch_qr(code)
    if batch_id is not None:
        batch = session.get(Batch, batch_id)
        if batch is None:
            raise NotFound("Партия из QR-кода не найдена", {"code": code})
        return _result(session, code, "batch_qr", session.get(Product, batch.product_id), batch)

    product = session.scalar(select(Product).where(Product.barcode == code))
    if product is not None:
        return _result(session, code, "barcode", product)

    product = session.scalar(select(Product).where(Product.sku == code))
    if product is not None:
        return _result(session, code, "sku", product)

    raise NotFound("Код не распознан: нет товара с таким штрихкодом или артикулом", {"code": code})
