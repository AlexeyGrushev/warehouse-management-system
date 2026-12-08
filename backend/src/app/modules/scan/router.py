from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.modules.auth.deps import require_role
from app.modules.auth.models import User
from app.modules.scan import service
from app.modules.scan.schemas import ScanResult

router = APIRouter(tags=["scan"])

DbSession = Annotated[Session, Depends(get_session, scope="function")]
Reader = Annotated[User, Depends(require_role("viewer"))]


@router.get("/scan/{code}", response_model=ScanResult)
def scan(code: str, session: DbSession, _: Reader) -> ScanResult:
    """Товар по штрихкоду или артикулу, партия по QR-коду; в ответе остатки товара."""
    return service.resolve(session, code)
