from datetime import date
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.catalog.models import Product
from app.modules.scan.qr import batch_qr_payload, parse_batch_qr
from tests.factories import add_batch, add_reserve, make_product
from tests.helpers import auth_header, make_user

BARCODE = "4006381333931"


def scan(client: TestClient, headers: dict, code: str):
    return client.get(f"/api/v1/scan/{quote(code, safe='')}", headers=headers)


@pytest.fixture
def user_id(session: Session) -> int:
    return make_user(session, "admin", email="seed-admin@example.com").id


def product_with_stock(session: Session, user_id: int, **overrides) -> Product:
    product = make_product(session, sku="MILK-1", name="Молоко", **overrides)
    product.barcode = BARCODE
    session.flush()
    add_batch(session, product, user_id, "10", batch_no="B-100", expires_at=date(2027, 1, 1))
    add_reserve(session, product, user_id, "3")
    return product


@pytest.mark.parametrize(
    ("code", "batch_id"),
    [("WMS:BATCH:15", 15), ("wms:batch:15", 15), ("WMS:BATCH:007", 7)],
)
def test_parse_batch_qr(code: str, batch_id: int) -> None:
    assert parse_batch_qr(code) == batch_id


@pytest.mark.parametrize(
    "code", ["WMS:BATCH:", "WMS:BATCH:x", "WMS:BATCH:1 2", "XWMS:BATCH:1", "12"]
)
def test_parse_batch_qr_ignores_foreign_codes(code: str) -> None:
    assert parse_batch_qr(code) is None


def test_batch_qr_payload_round_trip() -> None:
    assert parse_batch_qr(batch_qr_payload(321)) == 321


def test_scan_product_by_barcode(client: TestClient, session: Session, user_id: int) -> None:
    product = product_with_stock(session, user_id)
    response = scan(client, auth_header(make_user(session, "viewer")), BARCODE)
    assert response.status_code == 200
    body = response.json()
    assert body["kind"] == "product"
    assert body["matched_by"] == "barcode"
    assert body["product"]["id"] == product.id
    assert body["product"]["barcode"] == BARCODE
    assert body["batch"] is None
    assert body["is_archived"] is False
    assert body["stock"]["on_hand"] == "10.000"
    assert body["stock"]["reserved"] == "3.000"
    assert body["stock"]["available"] == "7.000"


def test_scan_product_by_sku(client: TestClient, session: Session, user_id: int) -> None:
    product = product_with_stock(session, user_id)
    body = scan(client, auth_header(make_user(session, "viewer")), "MILK-1").json()
    assert body["matched_by"] == "sku"
    assert body["product"]["id"] == product.id


def test_barcode_wins_over_sku_of_another_product(
    client: TestClient, session: Session, user_id: int
) -> None:
    other = make_product(session, sku=BARCODE, name="Артикул совпал со штрихкодом")
    product = product_with_stock(session, user_id)
    body = scan(client, auth_header(make_user(session, "viewer")), BARCODE).json()
    assert body["product"]["id"] == product.id
    assert body["product"]["id"] != other.id


def test_scan_batch_by_qr(client: TestClient, session: Session, user_id: int) -> None:
    product = product_with_stock(session, user_id)
    batch = add_batch(session, product, user_id, "5", batch_no="B-200")
    response = scan(client, auth_header(make_user(session, "viewer")), batch_qr_payload(batch.id))
    assert response.status_code == 200
    body = response.json()
    assert body["kind"] == "batch"
    assert body["matched_by"] == "batch_qr"
    assert body["batch"]["id"] == batch.id
    assert body["batch"]["batch_no"] == "B-200"
    assert body["batch"]["qty_remaining"] == "5.000"
    assert body["product"]["id"] == product.id
    assert body["stock"]["on_hand"] == "15.000"


def test_unknown_code_is_404_with_clear_text(client: TestClient, session: Session) -> None:
    response = scan(client, auth_header(make_user(session, "viewer")), "no-such-code")
    assert response.status_code == 404
    body = response.json()
    assert body["code"] == "NOT_FOUND"
    assert "не распознан" in body["detail"]
    assert body["meta"]["code"] == "no-such-code"


def test_unknown_batch_qr_is_404(client: TestClient, session: Session) -> None:
    response = scan(client, auth_header(make_user(session, "viewer")), "WMS:BATCH:999999")
    assert response.status_code == 404
    assert "Партия" in response.json()["detail"]


def test_archived_product_is_found_with_flag(
    client: TestClient, session: Session, user_id: int
) -> None:
    product = product_with_stock(session, user_id, is_active=False)
    body = scan(client, auth_header(make_user(session, "viewer")), BARCODE).json()
    assert body["product"]["id"] == product.id
    assert body["is_archived"] is True


def test_archived_product_batch_qr_has_flag(
    client: TestClient, session: Session, user_id: int
) -> None:
    product = product_with_stock(session, user_id, is_active=False)
    batch = add_batch(session, product, user_id, "1")
    body = scan(
        client, auth_header(make_user(session, "viewer")), batch_qr_payload(batch.id)
    ).json()
    assert body["is_archived"] is True


@pytest.mark.parametrize("suffix", ["\n", "\r\n", "  ", "\t"])
def test_trailing_whitespace_from_scanner_is_ignored(
    client: TestClient, session: Session, user_id: int, suffix: str
) -> None:
    product = product_with_stock(session, user_id)
    body = scan(client, auth_header(make_user(session, "viewer")), f"  {BARCODE}{suffix}").json()
    assert body["product"]["id"] == product.id
    assert body["code"] == BARCODE


def test_blank_code_is_404(client: TestClient, session: Session) -> None:
    assert scan(client, auth_header(make_user(session, "viewer")), "   ").status_code == 404


def test_every_role_can_read(client: TestClient, session: Session, user_id: int) -> None:
    product_with_stock(session, user_id)
    for role in ("viewer", "storekeeper", "admin"):
        user = make_user(session, role, email=f"{role}-x@example.com")
        assert scan(client, auth_header(user), BARCODE).status_code == 200


def test_scan_needs_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/scan/123").status_code == 401


def test_scan_sees_stock_without_batches(client: TestClient, session: Session) -> None:
    product = make_product(session, sku="EMPTY-1")
    body = scan(client, auth_header(make_user(session, "viewer")), "EMPTY-1").json()
    assert body["product"]["id"] == product.id
    assert body["stock"]["on_hand"] == "0.000"
    assert body["stock"]["available"] == "0.000"
