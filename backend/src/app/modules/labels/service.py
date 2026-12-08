from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.modules.catalog.models import Product
from app.modules.labels import render
from app.modules.scan.qr import batch_qr_payload
from app.modules.stock.models import Batch


def product_label(session: Session, product_id: int) -> str:
    product = session.get(Product, product_id)
    if product is None:
        raise NotFound("Товар не найден", {"product_id": str(product_id)})
    if product.barcode is None:
        raise Conflict(
            "У товара нет штрихкода: сначала задайте его или создайте внутренний код",
            {"product_id": str(product_id)},
        )
    return render.product_label_svg(name=product.name, sku=product.sku, barcode=product.barcode)


def batch_label(session: Session, batch_id: int) -> str:
    batch = session.get(Batch, batch_id)
    if batch is None:
        raise NotFound("Партия не найдена", {"batch_id": str(batch_id)})
    product = session.get(Product, batch.product_id)
    return render.batch_label_svg(
        payload=batch_qr_payload(batch.id),
        batch_no=batch.batch_no,
        name=product.name,
        sku=product.sku,
        expires_at=batch.expires_at,
    )
