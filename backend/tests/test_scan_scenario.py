"""Сквозной сценарий со сканером и граничные случаи; шаги идут через HTTP, как в интерфейсе."""

from datetime import date, timedelta
from urllib.parse import quote

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.catalog.barcode import internal_ean13
from app.modules.scan.qr import batch_qr_payload
from tests.factories import add_batch, make_product, make_supplier
from tests.helpers import auth_header, make_user

API = "/api/v1"


def scan(client: TestClient, headers: dict, code: str):
    return client.get(f"{API}/scan/{quote(code, safe='')}", headers=headers)


def new_product(client: TestClient, headers: dict, sku: str = "MLK-1", **extra) -> dict:
    category = client.post(f"{API}/categories", json={"name": f"Кат {sku}"}, headers=headers)
    body = {
        "sku": sku,
        "name": "Молоко 1 л",
        "category_id": category.json()["id"],
        "unit": "pcs",
        "min_stock": "5",
        **extra,
    }
    response = client.post(f"{API}/products", json=body, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def receive(client: TestClient, headers: dict, product_id: int, supplier_id: int, **extra) -> dict:
    body = {
        "product_id": product_id,
        "supplier_id": supplier_id,
        "batch_no": "B-1",
        "quantity": "20",
        "unit_cost": "55.00",
        "received_at": date.today().isoformat(),
        "expires_at": (date.today() + timedelta(days=30)).isoformat(),
        **extra,
    }
    response = client.post(f"{API}/receipts", json=body, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_receipt_label_scan_write_off(client: TestClient, session: Session) -> None:
    """Приход → этикетка → разбор кода сканером → списание по скану."""
    headers = auth_header(make_user(session))
    supplier = make_supplier(session)

    # Товар без штрихкода получает внутренний код, по нему можно напечатать этикетку
    product = new_product(client, headers)
    assert product["barcode"] is None
    with_code = client.post(f"{API}/products/{product['id']}/barcode", headers=headers).json()
    assert with_code["barcode"] == internal_ean13(product["id"])
    assert (
        client.get(f"{API}/products/{product['id']}/label.svg", headers=headers).status_code == 200
    )

    # Приход создаёт партию, у партии есть этикета с QR
    batch = receive(client, headers, product["id"], supplier.id)
    label = client.get(f"{API}/batches/{batch['id']}/label.svg", headers=headers)
    assert label.status_code == 200
    assert "B-1" in label.text

    # Сканер прочитал штрихкод товара: видим остаток
    by_barcode = scan(client, headers, with_code["barcode"]).json()
    assert by_barcode["kind"] == "product"
    assert by_barcode["stock"]["available"] == "20.000"

    # Сканер прочитал QR партии: находится и партия, и её товар
    by_qr = scan(client, headers, batch_qr_payload(batch["id"])).json()
    assert by_qr["kind"] == "batch"
    assert by_qr["batch"]["batch_no"] == "B-1"
    assert by_qr["product"]["id"] == product["id"]

    # Списание товара, найденного по скану
    written_off = client.post(
        f"{API}/write-offs",
        json={"product_id": by_barcode["product"]["id"], "quantity": "6", "reason": "SALE"},
        headers=headers,
    )
    assert written_off.status_code == 201
    after = scan(client, headers, with_code["barcode"]).json()
    assert after["stock"]["on_hand"] == "14.000"
    assert after["stock"]["available"] == "14.000"


def test_two_products_cannot_share_a_barcode(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    new_product(client, headers, "A-1", barcode="4006381333931")
    category = client.post(f"{API}/categories", json={"name": "Другая"}, headers=headers).json()
    duplicate = client.post(
        f"{API}/products",
        json={
            "sku": "A-2",
            "name": "Дубль",
            "category_id": category["id"],
            "unit": "pcs",
            "barcode": "4006381333931",
        },
        headers=headers,
    )
    assert duplicate.status_code == 409
    # по этому коду по-прежнему находится ровно первый товар
    assert scan(client, headers, "4006381333931").json()["product"]["sku"] == "A-1"


def test_code_with_spaces_and_newline_is_recognized(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    product = new_product(client, headers, barcode="4006381333931")
    for typed in ("4006381333931\n", "  4006381333931  ", "\t4006381333931\r\n"):
        body = scan(client, headers, typed).json()
        assert body["product"]["id"] == product["id"], repr(typed)


def test_batch_qr_with_trailing_newline_is_recognized(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    supplier = make_supplier(session)
    product = new_product(client, headers)
    batch = receive(client, headers, product["id"], supplier.id)
    body = scan(client, headers, f"{batch_qr_payload(batch['id'])}\n").json()
    assert body["batch"]["id"] == batch["id"]


def test_product_in_stocktaking_is_scanned_but_movements_are_blocked(
    client: TestClient, session: Session
) -> None:
    """Во время инвентаризации скан работает, а приход и списание по этому товару запрещены."""
    headers = auth_header(make_user(session))
    supplier = make_supplier(session)
    product = new_product(client, headers, barcode="4006381333931")
    receive(client, headers, product["id"], supplier.id)

    stocktaking = client.post(f"{API}/stocktakings", json={}, headers=headers).json()
    started = client.post(f"{API}/stocktakings/{stocktaking['id']}/start", headers=headers)
    assert started.status_code == 200

    assert scan(client, headers, "4006381333931").status_code == 200
    write_off = client.post(
        f"{API}/write-offs",
        json={"product_id": product["id"], "quantity": "1", "reason": "SALE"},
        headers=headers,
    )
    assert write_off.status_code == 409
    assert write_off.json()["code"] == "STOCKTAKING_IN_PROGRESS"
    receipt = client.post(
        f"{API}/receipts",
        json={
            "product_id": product["id"],
            "supplier_id": supplier.id,
            "batch_no": "B-2",
            "quantity": "1",
            "unit_cost": "1",
            "received_at": date.today().isoformat(),
        },
        headers=headers,
    )
    assert receipt.json()["code"] == "STOCKTAKING_IN_PROGRESS"


def test_scan_counts_into_stocktaking_line(client: TestClient, session: Session) -> None:
    """Подсчёт сканированием: каждый скан даёт товар, чьё количество растёт на единицу."""
    headers = auth_header(make_user(session))
    supplier = make_supplier(session)
    product = new_product(client, headers, barcode="4006381333931")
    receive(client, headers, product["id"], supplier.id, quantity="5")
    stocktaking = client.post(f"{API}/stocktakings", json={}, headers=headers).json()
    client.post(f"{API}/stocktakings/{stocktaking['id']}/start", headers=headers)

    counted = 0
    for _ in range(4):
        found = scan(client, headers, "4006381333931").json()["product"]
        counted += 1
        response = client.put(
            f"{API}/stocktakings/{stocktaking['id']}/lines/{found['id']}",
            json={"counted_qty": str(counted)},
            headers=headers,
        )
        assert response.status_code == 200
    line = next(item for item in response.json()["lines"] if item["product_id"] == product["id"])
    assert line["counted_qty"] == "4.000"

    closed = client.post(f"{API}/stocktakings/{stocktaking['id']}/close", headers=headers)
    assert closed.status_code == 200
    # недостача в одну штуку: на складе было 5, насчитали 4
    assert scan(client, headers, "4006381333931").json()["stock"]["on_hand"] == "4.000"


def test_archived_product_is_flagged_and_cannot_be_written_off(
    client: TestClient, session: Session
) -> None:
    headers = auth_header(make_user(session))
    product = new_product(client, headers, barcode="4006381333931")
    assert (
        client.post(f"{API}/products/{product['id']}/archive", headers=headers).status_code == 204
    )

    body = scan(client, headers, "4006381333931").json()
    assert body["is_archived"] is True
    write_off = client.post(
        f"{API}/write-offs",
        json={"product_id": product["id"], "quantity": "1", "reason": "SALE"},
        headers=headers,
    )
    assert write_off.status_code in (409, 422)


def test_batch_of_archived_product_still_resolves(client: TestClient, session: Session) -> None:
    user = make_user(session)
    product = make_product(session, is_active=False)
    batch = add_batch(session, product, user.id, "3")
    body = scan(client, auth_header(user), batch_qr_payload(batch.id)).json()
    assert body["batch"]["id"] == batch.id
    assert body["is_archived"] is True


def test_unknown_code_does_not_change_anything(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    new_product(client, headers, barcode="4006381333931")
    before = client.get(f"{API}/movements", headers=headers).json()["total"]
    assert scan(client, headers, "9999999999994").status_code == 404
    assert client.get(f"{API}/movements", headers=headers).json()["total"] == before
