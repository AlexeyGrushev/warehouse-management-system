import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.catalog.barcode import (
    ean13_check_digit,
    internal_ean13,
    is_valid_ean13,
    normalize_scanned,
)
from tests.helpers import auth_header, make_user

URL = "/api/v1/products"
VALID_EAN = "4006381333931"
OTHER_VALID_EAN = "5901234123457"


def category_id(client: TestClient, headers: dict) -> int:
    return client.post("/api/v1/categories", json={"name": "Категория"}, headers=headers).json()[
        "id"
    ]


def payload(category: int, **overrides) -> dict:
    return {"sku": "BC-1", "name": "Товар", "category_id": category, "unit": "pcs", **overrides}


@pytest.mark.parametrize(
    ("first_twelve", "digit"),
    [("400638133393", 1), ("590123412345", 7), ("200000000001", 5), ("000000000000", 0)],
)
def test_check_digit(first_twelve: str, digit: int) -> None:
    assert ean13_check_digit(first_twelve) == digit


def test_check_digit_needs_twelve_digits() -> None:
    with pytest.raises(ValueError):
        ean13_check_digit("12345")
    with pytest.raises(ValueError):
        ean13_check_digit("40063813339A")


@pytest.mark.parametrize(
    ("code", "valid"),
    [
        (VALID_EAN, True),
        (OTHER_VALID_EAN, True),
        ("4006381333932", False),  # неверная контрольная цифра
        ("400638133393", False),  # 12 цифр
        ("40063813339311", False),  # 14 цифр
        ("400638133393A", False),
        ("", False),
    ],
)
def test_is_valid_ean13(code: str, valid: bool) -> None:
    assert is_valid_ean13(code) is valid


def test_internal_code_is_valid_ean13_with_prefix_200() -> None:
    code = internal_ean13(42)
    assert code.startswith("200")
    assert len(code) == 13
    assert is_valid_ean13(code)
    assert internal_ean13(42) != internal_ean13(43)


def test_internal_code_rejects_out_of_range_id() -> None:
    with pytest.raises(ValueError):
        internal_ean13(0)
    with pytest.raises(ValueError):
        internal_ean13(10**9)


def test_normalize_scanned_strips_spaces_and_newline() -> None:
    assert normalize_scanned("  4006381333931\r\n") == "4006381333931"


def test_create_product_with_ean13(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    response = client.post(
        URL, json=payload(category_id(client, headers), barcode=VALID_EAN), headers=headers
    )
    assert response.status_code == 201
    assert response.json()["barcode"] == VALID_EAN


def test_barcode_is_optional(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    response = client.post(URL, json=payload(category_id(client, headers)), headers=headers)
    assert response.status_code == 201
    assert response.json()["barcode"] is None


def test_wrong_check_digit_is_rejected(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    response = client.post(
        URL,
        json=payload(category_id(client, headers), barcode="4006381333932"),
        headers=headers,
    )
    assert response.status_code == 422
    assert "контрольная цифра" in response.json()["meta"]["errors"][0]["message"]


def test_internal_code_of_any_shape_is_accepted(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    response = client.post(
        URL, json=payload(category_id(client, headers), barcode="SHELF-A12"), headers=headers
    )
    assert response.status_code == 201
    assert response.json()["barcode"] == "SHELF-A12"


def test_barcode_is_stripped_and_limited_to_64(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    category = category_id(client, headers)
    ok = client.post(URL, json=payload(category, barcode="  CODE-1  "), headers=headers)
    assert ok.json()["barcode"] == "CODE-1"
    too_long = client.post(
        URL, json=payload(category, sku="BC-2", barcode="X" * 65), headers=headers
    )
    assert too_long.status_code == 422
    blank = client.post(URL, json=payload(category, sku="BC-3", barcode="   "), headers=headers)
    assert blank.status_code == 422


def test_duplicate_barcode_conflicts_on_create(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    category = category_id(client, headers)
    assert (
        client.post(URL, json=payload(category, barcode=VALID_EAN), headers=headers).status_code
        == 201
    )
    response = client.post(
        URL, json=payload(category, sku="BC-2", barcode=VALID_EAN), headers=headers
    )
    assert response.status_code == 409
    assert response.json()["meta"]["barcode"] == VALID_EAN


def test_two_products_without_barcode_do_not_conflict(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    category = category_id(client, headers)
    for sku in ("A-1", "A-2"):
        assert client.post(URL, json=payload(category, sku=sku), headers=headers).status_code == 201


def test_update_barcode_and_clear_it(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    product = client.post(URL, json=payload(category_id(client, headers)), headers=headers).json()
    updated = client.patch(
        f"{URL}/{product['id']}", json={"barcode": VALID_EAN}, headers=headers
    ).json()
    assert updated["barcode"] == VALID_EAN
    cleared = client.patch(f"{URL}/{product['id']}", json={"barcode": None}, headers=headers)
    assert cleared.status_code == 200
    assert cleared.json()["barcode"] is None


def test_update_to_taken_barcode_conflicts(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    category = category_id(client, headers)
    client.post(URL, json=payload(category, barcode=VALID_EAN), headers=headers)
    second = client.post(URL, json=payload(category, sku="BC-2"), headers=headers).json()
    response = client.patch(f"{URL}/{second['id']}", json={"barcode": VALID_EAN}, headers=headers)
    assert response.status_code == 409


def test_resaving_own_barcode_is_not_a_conflict(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    product = client.post(
        URL, json=payload(category_id(client, headers), barcode=VALID_EAN), headers=headers
    ).json()
    response = client.patch(
        f"{URL}/{product['id']}", json={"barcode": VALID_EAN, "name": "Новое"}, headers=headers
    )
    assert response.status_code == 200


def test_generate_internal_barcode(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    product = client.post(URL, json=payload(category_id(client, headers)), headers=headers).json()
    response = client.post(f"{URL}/{product['id']}/barcode", headers=headers)
    assert response.status_code == 200
    barcode = response.json()["barcode"]
    assert barcode == internal_ean13(product["id"])
    assert is_valid_ean13(barcode)


def test_generate_refuses_when_barcode_exists(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    product = client.post(
        URL, json=payload(category_id(client, headers), barcode=VALID_EAN), headers=headers
    ).json()
    response = client.post(f"{URL}/{product['id']}/barcode", headers=headers)
    assert response.status_code == 409


def test_generate_refuses_when_internal_code_is_taken(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    category = category_id(client, headers)
    product = client.post(URL, json=payload(category), headers=headers).json()
    taken = internal_ean13(product["id"])
    client.post(URL, json=payload(category, sku="BC-2", barcode=taken), headers=headers)
    assert client.post(f"{URL}/{product['id']}/barcode", headers=headers).status_code == 409


def test_generate_unknown_product_is_404(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    assert client.post(f"{URL}/999999/barcode", headers=headers).status_code == 404


def test_viewer_cannot_generate_barcode(client: TestClient, session: Session) -> None:
    storekeeper = make_user(session)
    product = client.post(
        URL,
        json=payload(category_id(client, auth_header(storekeeper))),
        headers=auth_header(storekeeper),
    ).json()
    viewer = make_user(session, "viewer")
    assert (
        client.post(f"{URL}/{product['id']}/barcode", headers=auth_header(viewer)).status_code
        == 403
    )


def test_barcode_is_in_product_list(client: TestClient, session: Session) -> None:
    headers = auth_header(make_user(session))
    client.post(URL, json=payload(category_id(client, headers), barcode=VALID_EAN), headers=headers)
    items = client.get(URL, headers=headers).json()["items"]
    assert items[0]["barcode"] == VALID_EAN
