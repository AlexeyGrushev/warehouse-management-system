from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.modules.auth.deps import require_role
from app.modules.auth.models import User
from app.modules.labels import service

router = APIRouter(tags=["labels"])

DbSession = Annotated[Session, Depends(get_session, scope="function")]
Reader = Annotated[User, Depends(require_role("viewer"))]

SVG = "image/svg+xml"


@router.get(
    "/products/{product_id}/label.svg",
    response_class=Response,
    responses={200: {"content": {SVG: {}}}},
)
def product_label(product_id: int, session: DbSession, _: Reader) -> Response:
    """Этикетка товара 60×40 мм: название, артикул и штрихкод."""
    return Response(service.product_label(session, product_id), media_type=SVG)


@router.get(
    "/batches/{batch_id}/label.svg",
    response_class=Response,
    responses={200: {"content": {SVG: {}}}},
)
def batch_label(batch_id: int, session: DbSession, _: Reader) -> Response:
    """Этикетка партии 60×40 мм: QR-код, номер партии, товар и срок годности."""
    return Response(service.batch_label(session, batch_id), media_type=SVG)
