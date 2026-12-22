import pytest
from rest_framework.test import APIClient

from .models import ClubApplication

PAYLOAD = {
    "full_name": "Ada Lovelace",
    "email": "ada@example.com",
    "company": "Analytical Engines",
    "linkedin_url": "https://www.linkedin.com/in/ada",
    "note": "I can introduce operators in Lisbon, and I hope to meet founders I can hire with.",
}


@pytest.fixture
def api():
    return APIClient()


@pytest.mark.django_db
def test_apply_creates_application(api):
    res = api.post("/api/club/olisipo/apply/", PAYLOAD, format="json")
    assert res.status_code == 201
    assert ClubApplication.objects.filter(email="ada@example.com").exists()


@pytest.mark.django_db
def test_apply_updates_existing_email(api):
    api.post("/api/club/olisipo/apply/", PAYLOAD, format="json")
    res = api.post(
        "/api/club/olisipo/apply/",
        {**PAYLOAD, "company": "Difference Engine Ltd"},
        format="json",
    )
    assert res.status_code == 200
    assert ClubApplication.objects.filter(email="ada@example.com").count() == 1
    assert ClubApplication.objects.get(email="ada@example.com").company == "Difference Engine Ltd"


@pytest.mark.django_db
def test_apply_rejects_short_note(api):
    res = api.post("/api/club/olisipo/apply/", {**PAYLOAD, "note": "Hi"}, format="json")
    assert res.status_code == 400
    assert not ClubApplication.objects.exists()
