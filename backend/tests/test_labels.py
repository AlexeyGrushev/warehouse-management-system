import re
import xml.etree.ElementTree as ET
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.catalog.barcode import internal_ean13, is_valid_ean13
from app.modules.labels.render import (
    batch_label_svg,
    ean13_modules,
    product_label_svg,
    qr_matrix,
)
from tests.factories import add_batch, make_product
from tests.helpers import auth_header, make_user

EAN = "4006381333931"
# Эталон: 95 модулей этого кода, раскодированных независимым декодером (zxing) при проверке
EAN_MODULES = (
    "10100011010100111010111101111010001001011001101010"
    "100001010000101000010111010010000101100110101"
)
SVG_NS = "{http://www.w3.org/2000/svg}"


def parse(svg: str) -> ET.Element:
    return ET.fromstring(svg)


def texts(svg: str) -> list[str]:
    return [node.text or "" for node in parse(svg).iter(f"{SVG_NS}text")]


# ---------------------------------------------------------------- EAN-13


def test_ean13_modules_match_reference() -> None:
    assert ean13_modules(EAN) == EAN_MODULES


@pytest.mark.parametrize("code", [EAN, "5901234123457", internal_ean13(1), internal_ean13(999)])
def test_ean13_structure(code: str) -> None:
    modules = ean13_modules(code)
    assert len(modules) == 95
    assert set(modules) <= {"0", "1"}
    assert modules[:3] == "101"
    assert modules[45:50] == "01010"
    assert modules[-3:] == "101"


def test_ean13_digits_can_be_decoded_back() -> None:
    """Обратное чтение по таблицам L/G/R: восстанавливаются все 13 цифр."""
    left_l = {"0001101": 0, "0011001": 1, "0010011": 2, "0111101": 3, "0100011": 4,
              "0110001": 5, "0101111": 6, "0111011": 7, "0110111": 8, "0001011": 9}  # fmt: skip
    left_g = {"0100111": 0, "0110011": 1, "0011011": 2, "0100001": 3, "0011101": 4,
              "0111001": 5, "0000101": 6, "0010001": 7, "0001001": 8, "0010111": 9}  # fmt: skip
    right = {"1110010": 0, "1100110": 1, "1101100": 2, "1000010": 3, "1011100": 4,
             "1001110": 5, "1010000": 6, "1000100": 7, "1001000": 8, "1110100": 9}  # fmt: skip
    parity_to_first = {"LLLLLL": 0, "LLGLGG": 1, "LLGGLG": 2, "LLGGGL": 3, "LGLLGG": 4,
                       "LGGLLG": 5, "LGGGLL": 6, "LGLGLG": 7, "LGLGGL": 8, "LGGLGL": 9}  # fmt: skip

    modules = ean13_modules(EAN)
    digits, parity = [], ""
    for index in range(6):
        chunk = modules[3 + index * 7 : 10 + index * 7]
        if chunk in left_l:
            digits.append(left_l[chunk])
            parity += "L"
        else:
            digits.append(left_g[chunk])
            parity += "G"
    for index in range(6):
        digits.append(right[modules[50 + index * 7 : 57 + index * 7]])
    decoded = str(parity_to_first[parity]) + "".join(map(str, digits))
    assert decoded == EAN


def test_ean13_rejects_invalid_code() -> None:
    with pytest.raises(ValueError):
        ean13_modules("4006381333932")
    with pytest.raises(ValueError):
        ean13_modules("SHELF-1")


def test_qr_matrix_is_square_with_finder_patterns() -> None:
    matrix = qr_matrix("WMS:BATCH:42")
    size = len(matrix)
    assert size >= 21
    assert all(len(row) == size for row in matrix)
    # три «глаза» в углах: тёмная рамка 7×7 в левом верхнем, правом верхнем и левом нижнем
    for row, col in ((0, 0), (0, size - 7), (size - 7, 0)):
        assert all(matrix[row][col + offset] for offset in range(7))
        assert all(matrix[row + 6][col + offset] for offset in range(7))
        assert all(matrix[row + offset][col] for offset in range(7))


# ---------------------------------------------------------------- SVG


def test_product_label_with_ean13_is_valid_svg() -> None:
    svg = product_label_svg(name="Молоко 1 л", sku="MLK-1", barcode=EAN)
    root = parse(svg)
    assert root.get("width") == "60mm"
    assert root.get("height") == "40mm"
    assert root.get("viewBox") == "0 0 240 160"
    shown = texts(svg)
    assert "Молоко 1 л" in shown
    assert "Арт. MLK-1" in shown
    # цифры под штрихами: первая отдельно, затем группы 6 + 6
    assert shown[-3:] == ["4", "006381", "333931"]


def test_product_label_bars_match_modules() -> None:
    """Суммарная ширина чёрных штрихов в SVG равна числу единиц в модулях (модуль = 2 точки)."""
    svg = product_label_svg(name="Товар", sku="A", barcode=EAN)
    path = next(
        node.get("d") for node in parse(svg).iter(f"{SVG_NS}path") if "h2" in node.get("d", "")
    )
    black = sum(float(width) for width in re.findall(r"h(\d+(?:\.\d+)?)v", path))
    assert black == EAN_MODULES.count("1") * 2


def test_product_label_with_internal_code_uses_qr() -> None:
    svg = product_label_svg(name="Ручка", sku="STN-2", barcode="SHELF-A12")
    assert "SHELF-A12" in texts(svg)
    assert len(list(parse(svg).iter(f"{SVG_NS}path"))) == 1


def test_label_escapes_markup_in_names() -> None:
    svg = product_label_svg(name='Ручка & <b>"синяя"</b>', sku="A&B", barcode=EAN)
    parse(svg)  # не падает: XML корректный
    assert "<b>" not in svg
    assert "Ручка & <b>" in "".join(texts(svg))


def test_label_strips_control_characters() -> None:
    svg = product_label_svg(name="Молоко\x00\x07\nсвежее", sku="A", barcode=EAN)
    parse(svg)
    assert any("Молоко" in text and "свежее" in text for text in texts(svg))


def test_long_name_is_wrapped_and_truncated() -> None:
    svg = product_label_svg(name="Очень " * 40, sku="A", barcode=EAN)
    name_lines = [t for t in texts(svg) if t.startswith("Очень")]
    assert len(name_lines) == 2
    assert name_lines[-1].endswith("…")


def test_batch_label_shows_batch_expiry_and_product() -> None:
    svg = batch_label_svg(
        payload="WMS:BATCH:5",
        batch_no="20261124-2",
        name="Молоко",
        sku="MLK-1",
        expires_at=date(2027, 1, 3),
    )
    parse(svg)
    shown = texts(svg)
    assert "20261124-2" in shown
    assert "Молоко" in shown
    assert "Годен до 03.01.2027" in shown


def test_batch_label_without_expiry() -> None:
    svg = batch_label_svg(
        payload="WMS:BATCH:5", batch_no="B", name="Тетрадь", sku="S", expires_at=None
    )
    assert "Срок не ограничен" in texts(svg)


# ---------------------------------------------------------------- HTTP


@pytest.fixture
def headers(session: Session) -> dict:
    return auth_header(make_user(session, "viewer"))


def test_product_label_endpoint(client: TestClient, session: Session, headers: dict) -> None:
    product = make_product(session, sku="MLK-1", name="Молоко")
    product.barcode = EAN
    session.flush()
    response = client.get(f"/api/v1/products/{product.id}/label.svg", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("image/svg+xml")
    assert "Молоко" in texts(response.text)


def test_product_label_for_generated_internal_code(client: TestClient, session: Session) -> None:
    storekeeper = auth_header(make_user(session))
    product = make_product(session, sku="NEW-1", name="Новый")
    assert (
        client.post(f"/api/v1/products/{product.id}/barcode", headers=storekeeper).status_code
        == 200
    )
    response = client.get(f"/api/v1/products/{product.id}/label.svg", headers=storekeeper)
    code = internal_ean13(product.id)
    assert is_valid_ean13(code)
    assert code[:1] in texts(response.text)
    assert code[1:7] in texts(response.text)


def test_product_label_without_barcode_is_409(
    client: TestClient, session: Session, headers: dict
) -> None:
    product = make_product(session)
    response = client.get(f"/api/v1/products/{product.id}/label.svg", headers=headers)
    assert response.status_code == 409
    assert "штрихкод" in response.json()["detail"]


def test_product_label_unknown_product_is_404(client: TestClient, headers: dict) -> None:
    assert client.get("/api/v1/products/999999/label.svg", headers=headers).status_code == 404


def test_batch_label_endpoint(client: TestClient, session: Session, headers: dict) -> None:
    user = make_user(session, "admin", email="a@example.com")
    product = make_product(session, sku="MLK-1", name="Молоко")
    batch = add_batch(session, product, user.id, "5", batch_no="B-77", expires_at=date(2027, 2, 1))
    response = client.get(f"/api/v1/batches/{batch.id}/label.svg", headers=headers)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("image/svg+xml")
    shown = texts(response.text)
    assert "B-77" in shown
    assert "Годен до 01.02.2027" in shown


def test_batch_label_unknown_batch_is_404(client: TestClient, headers: dict) -> None:
    assert client.get("/api/v1/batches/999999/label.svg", headers=headers).status_code == 404


def test_labels_need_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/products/1/label.svg").status_code == 401
    assert client.get("/api/v1/batches/1/label.svg").status_code == 401
