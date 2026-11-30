from django.core.cache import cache
import pytest
from rest_framework.test import APIClient

from accounts.models import User
from connections.models import Connection
from notifications.models import Notification
from orgs.models import OrgMembership, Organization

from .models import Conversation, Message, MessageReport, OrgMessage, UserBlock
from .services import get_or_create_conversation, get_or_create_org_conversation
from .views import CONVERSATIONS_PER_DAY, MESSAGES_PER_HOUR, REPORTS_PER_DAY


def _connect(user_a, user_b):
    first, second = sorted([user_a, user_b], key=lambda u: u.id)
    Connection.objects.create(user_one=first, user_two=second)


@pytest.fixture(autouse=True)
def _clear_ratelimit_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def alice(db):
    return User.objects.create_user(username="alice", email="alice@example.com", password="x")


@pytest.fixture
def bob(db):
    return User.objects.create_user(username="bob", email="bob@example.com", password="x")


@pytest.fixture
def carol(db):
    return User.objects.create_user(username="carol", email="carol@example.com", password="x")


@pytest.mark.django_db
def test_message_contacts_lists_connections(api, alice, bob, carol):
    api.force_authenticate(alice)
    _connect(alice, bob)
    _connect(carol, alice)

    res = api.get("/api/contacts/")
    assert res.status_code == 200
    ids = {item["id"] for item in res.data["items"]}
    assert ids == {bob.id, carol.id}


@pytest.mark.django_db
def test_starting_a_conversation_twice_reuses_the_same_row(api, alice, bob):
    _connect(alice, bob)
    api.force_authenticate(alice)

    first = api.post("/api/conversations/", {"user_id": bob.id}, format="json")
    assert first.status_code == 201
    second = api.post("/api/conversations/", {"user_id": bob.id}, format="json")
    assert second.status_code == 201
    assert first.data["id"] == second.data["id"]
    assert Conversation.objects.count() == 1

    # Starting it from Bob's side finds the same ordered-pair row.
    api.force_authenticate(bob)
    third = api.post("/api/conversations/", {"user_id": alice.id}, format="json")
    assert third.data["id"] == first.data["id"]


@pytest.mark.django_db
def test_cannot_message_self(api, alice):
    api.force_authenticate(alice)
    res = api.post("/api/conversations/", {"user_id": alice.id}, format="json")
    assert res.status_code == 400


@pytest.mark.django_db
def test_guard_non_participant_gets_404_never_403(api, alice, bob, carol):
    conversation = get_or_create_conversation(alice, bob)

    api.force_authenticate(carol)
    res = api.get(f"/api/conversations/{conversation.id}/messages/")
    assert res.status_code == 404

    res = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
    assert res.status_code == 404


@pytest.mark.django_db
def test_send_and_read_marks_unread_messages_read(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)

    api.force_authenticate(alice)
    sent = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hey bob"}, format="json")
    assert sent.status_code == 201
    assert sent.data["is_mine"] is True

    # Before Bob opens the thread, Bob's conversation list shows 1 unread.
    api.force_authenticate(bob)
    listing = api.get("/api/conversations/")
    assert listing.data["items"][0]["unread_count"] == 1

    api.get(f"/api/conversations/{conversation.id}/messages/")  # opens the thread -> marks read
    message = Message.objects.get(conversation=conversation)
    assert message.read_at is not None

    listing_after = api.get("/api/conversations/")
    assert listing_after.data["items"][0]["unread_count"] == 0


@pytest.mark.django_db
def test_poll_after_returns_only_new_messages_and_skips_a_quiet_write(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    first = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "one"}, format="json")
    second = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "two"}, format="json")

    api.force_authenticate(bob)
    caught_up = api.get(
        f"/api/conversations/{conversation.id}/messages/?after={first.data['id']}"
    )
    assert caught_up.status_code == 200
    assert [item["body"] for item in caught_up.data["items"]] == ["two"]
    assert Message.objects.get(pk=second.data["id"]).read_at is not None

    quiet = api.get(
        f"/api/conversations/{conversation.id}/messages/?after={second.data['id']}"
    )
    assert quiet.status_code == 200
    assert quiet.data["items"] == []

    assert api.get(
        f"/api/conversations/{conversation.id}/messages/?after=nope"
    ).status_code == 400


@pytest.mark.django_db
def test_unread_count_endpoint(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hey bob"}, format="json")

    api.force_authenticate(bob)
    assert api.get("/api/messaging/unread-count/").data["unread_count"] == 1

    api.get(f"/api/conversations/{conversation.id}/messages/")
    assert api.get("/api/messaging/unread-count/").data["unread_count"] == 0


@pytest.mark.django_db
def test_conversation_list_includes_last_message_preview(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hey bob"}, format="json")

    listing = api.get("/api/conversations/")
    item = listing.data["items"][0]
    assert item["last_message"]["body"] == "hey bob"
    assert item["last_message"]["is_mine"] is True

    api.force_authenticate(bob)
    listing = api.get("/api/conversations/")
    item = listing.data["items"][0]
    assert item["last_message"]["body"] == "hey bob"
    assert item["last_message"]["is_mine"] is False


@pytest.mark.django_db
def test_empty_message_body_rejected(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    res = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "   "}, format="json")
    assert res.status_code == 400


@pytest.mark.django_db
def test_message_rate_limit(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    for _ in range(MESSAGES_PER_HOUR):
        res = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
        assert res.status_code == 201
    over_limit = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
    assert over_limit.status_code == 429


@pytest.mark.django_db
def test_new_conversation_rate_limit(api, alice):
    api.force_authenticate(alice)
    for i in range(CONVERSATIONS_PER_DAY):
        target = User.objects.create_user(username=f"user{i}", email=f"user{i}@example.com", password="x")
        _connect(alice, target)
        res = api.post("/api/conversations/", {"user_id": target.id}, format="json")
        assert res.status_code == 201
    extra = User.objects.create_user(username="oneTooMany", email="onetoomany@example.com", password="x")
    _connect(alice, extra)
    over_limit = api.post("/api/conversations/", {"user_id": extra.id}, format="json")
    assert over_limit.status_code == 429


@pytest.mark.django_db
def test_sending_a_message_notifies_the_recipient(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)

    api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
    notification = Notification.objects.filter(user=bob, kind=Notification.Kind.MESSAGE).first()
    assert notification is not None
    assert "hi" in notification.body


@pytest.mark.django_db
def test_repeated_messages_update_the_same_notification_within_the_aggregation_window(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)

    api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "first"}, format="json")
    api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "second"}, format="json")

    notifications = Notification.objects.filter(user=bob, kind=Notification.Kind.MESSAGE)
    assert notifications.count() == 1
    assert "second" in notifications.first().body


@pytest.fixture
def org(db, alice):
    from billing.testing import grant_plan

    organization = Organization.objects.create(name="Acme", slug="acme")
    OrgMembership.objects.create(org=organization, user=alice, role=OrgMembership.Role.OWNER)
    grant_plan(organization)
    return organization


@pytest.mark.django_db
def test_org_conversation_list_and_reply(api, alice, bob, org):
    conversation = get_or_create_org_conversation(org, bob)
    OrgMessage.objects.create(org_conversation=conversation, sender=bob, body="Hello Acme")

    api.force_authenticate(alice)
    listing = api.get(f"/api/orgs/{org.slug}/conversations/")
    assert listing.status_code == 200
    assert len(listing.data["items"]) == 1
    assert listing.data["items"][0]["unread_count"] == 1

    res = api.post(
        f"/api/orgs/{org.slug}/conversations/{conversation.id}/messages/",
        {"body": "Thanks for reaching out"},
        format="json",
    )
    assert res.status_code == 201

    opened = api.get(f"/api/orgs/{org.slug}/conversations/{conversation.id}/messages/")
    assert opened.status_code == 200

    listing_after = api.get(f"/api/orgs/{org.slug}/conversations/")
    assert listing_after.data["items"][0]["unread_count"] == 0


@pytest.mark.django_db
def test_cannot_start_conversation_with_someone_who_blocked_you(api, alice, bob):
    UserBlock.objects.create(blocker=bob, blocked=alice)

    api.force_authenticate(alice)
    res = api.post("/api/conversations/", {"user_id": bob.id}, format="json")
    assert res.status_code == 403
    assert not Conversation.objects.exists()


@pytest.mark.django_db
def test_cannot_start_conversation_with_someone_you_blocked(api, alice, bob):
    UserBlock.objects.create(blocker=alice, blocked=bob)

    api.force_authenticate(alice)
    res = api.post("/api/conversations/", {"user_id": bob.id}, format="json")
    assert res.status_code == 403


@pytest.mark.django_db
def test_blocked_user_cannot_send_message_in_existing_conversation(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    UserBlock.objects.create(blocker=alice, blocked=bob)

    api.force_authenticate(bob)
    res = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
    assert res.status_code == 403
    assert not Message.objects.exists()


@pytest.mark.django_db
def test_blocker_also_cannot_send_message_after_blocking(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    UserBlock.objects.create(blocker=alice, blocked=bob)

    api.force_authenticate(alice)
    res = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
    assert res.status_code == 403


@pytest.mark.django_db
def test_unblock_restores_ability_to_message(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    UserBlock.objects.create(blocker=alice, blocked=bob)

    api.force_authenticate(alice)
    res = api.delete(f"/api/blocks/{bob.id}/")
    assert res.status_code == 204
    assert not UserBlock.objects.exists()

    res = api.post(f"/api/conversations/{conversation.id}/messages/", {"body": "hi"}, format="json")
    assert res.status_code == 201


@pytest.mark.django_db
def test_cannot_block_self(api, alice):
    api.force_authenticate(alice)
    res = api.post("/api/blocks/", {"user_id": alice.id}, format="json")
    assert res.status_code == 400
    assert not UserBlock.objects.exists()


@pytest.mark.django_db
def test_block_is_idempotent_and_listed_for_blocker_only(api, alice, bob):
    api.force_authenticate(alice)
    first = api.post("/api/blocks/", {"user_id": bob.id}, format="json")
    assert first.status_code == 204
    second = api.post("/api/blocks/", {"user_id": bob.id}, format="json")
    assert second.status_code == 204
    assert UserBlock.objects.count() == 1

    listing = api.get("/api/blocks/")
    assert listing.status_code == 200
    assert [item["id"] for item in listing.data["items"]] == [bob.id]

    api.force_authenticate(bob)
    bobs_listing = api.get("/api/blocks/")
    assert bobs_listing.data["items"] == []


@pytest.mark.django_db
def test_report_conversation_records_reported_user_and_reason(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)

    res = api.post(
        f"/api/conversations/{conversation.id}/report/",
        {"reason": "harassment", "details": "unwanted messages"},
        format="json",
    )
    assert res.status_code == 201

    report = MessageReport.objects.get()
    assert report.reporter_id == alice.id
    assert report.reported_user_id == bob.id
    assert report.conversation_id == conversation.id
    assert report.reason == "harassment"
    assert report.details == "unwanted messages"


@pytest.mark.django_db
def test_report_rejects_invalid_reason(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)

    res = api.post(
        f"/api/conversations/{conversation.id}/report/", {"reason": "not-a-real-reason"}, format="json"
    )
    assert res.status_code == 400
    assert not MessageReport.objects.exists()


@pytest.mark.django_db
def test_reporting_non_participant_conversation_gets_404(api, alice, bob, carol):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(carol)

    res = api.post(f"/api/conversations/{conversation.id}/report/", {"reason": "unsolicited"}, format="json")
    assert res.status_code == 404


@pytest.mark.django_db
def test_report_user_without_conversation(api, alice, bob):
    """A co-founder card can be reported before the two have ever matched,
    so there's no conversation to attach the report to."""
    api.force_authenticate(alice)

    res = api.post(
        "/api/reports/",
        {"user_id": bob.id, "reason": "scam", "details": "fake company"},
        format="json",
    )
    assert res.status_code == 201

    report = MessageReport.objects.get()
    assert report.reporter_id == alice.id
    assert report.reported_user_id == bob.id
    assert report.conversation_id is None
    assert report.reason == "scam"
    assert report.details == "fake company"


@pytest.mark.django_db
def test_report_feed_post_by_activity_id(api, alice, bob):
    """Org feed posts omit author in the payload — the report still needs a
    person for Nexus, so activity_id resolves to the org owner."""
    from django.utils import timezone

    from billing.testing import grant_plan
    from orgs.models import Activity

    organization = Organization.objects.create(name="Reported Co", slug="reported-co")
    OrgMembership.objects.create(org=organization, user=bob, role=OrgMembership.Role.OWNER)
    grant_plan(organization)
    activity = Activity.objects.create(
        org=organization,
        kind=Activity.Kind.NEWS,
        title="Spam",
        body="Buy now",
        occurred_at=timezone.now(),
    )
    api.force_authenticate(alice)

    res = api.post(
        "/api/reports/",
        {"activity_id": activity.id, "reason": "scam", "details": "Looks fake"},
        format="json",
    )
    assert res.status_code == 201

    report = MessageReport.objects.get()
    assert report.reported_user_id == bob.id
    assert report.details.startswith(f"Feed post #{activity.id}")
    assert "Looks fake" in report.details


@pytest.mark.django_db
def test_report_user_requires_authentication(api, bob):
    res = api.post("/api/reports/", {"user_id": bob.id, "reason": "scam"}, format="json")
    assert res.status_code in (401, 403)
    assert not MessageReport.objects.exists()


@pytest.mark.django_db
def test_cannot_report_yourself(api, alice):
    api.force_authenticate(alice)
    res = api.post("/api/reports/", {"user_id": alice.id, "reason": "scam"}, format="json")
    assert res.status_code == 400
    assert not MessageReport.objects.exists()


@pytest.mark.django_db
def test_report_unknown_user_gets_404(api, alice):
    api.force_authenticate(alice)
    res = api.post("/api/reports/", {"user_id": 99999, "reason": "scam"}, format="json")
    assert res.status_code == 404
    assert not MessageReport.objects.exists()


@pytest.mark.django_db
def test_report_user_shares_the_reporters_daily_budget(api, alice, bob, carol):
    """The rate limit is per reporter, not per surface — otherwise the
    standalone endpoint would double everyone's reporting budget."""
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    for _ in range(REPORTS_PER_DAY):
        res = api.post(f"/api/conversations/{conversation.id}/report/", {"reason": "unsolicited"}, format="json")
        assert res.status_code == 201

    over_limit = api.post("/api/reports/", {"user_id": carol.id, "reason": "unsolicited"}, format="json")
    assert over_limit.status_code == 429


@pytest.mark.django_db
def test_report_rate_limit(api, alice, bob):
    conversation = get_or_create_conversation(alice, bob)
    api.force_authenticate(alice)
    for _ in range(REPORTS_PER_DAY):
        res = api.post(f"/api/conversations/{conversation.id}/report/", {"reason": "unsolicited"}, format="json")
        assert res.status_code == 201
    over_limit = api.post(f"/api/conversations/{conversation.id}/report/", {"reason": "unsolicited"}, format="json")
    assert over_limit.status_code == 429
