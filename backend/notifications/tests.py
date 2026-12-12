import json
from datetime import date, timedelta

import pytest
from django.core import mail
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import InvestorProfile, User
from accounts.testing import unlock
from affiliations.models import Affiliation, RoleType
from analytics.models import PersonProfileView
from orgs.models import Activity, FundraiseRound, OrgFollow, OrgMembership, Organization

from .milestones import (
    check_credibility_level_milestone,
    check_first_post_milestone,
    check_follower_milestone,
    check_org_anniversary_milestone,
    check_round_closed_milestone,
)
from .models import DigestSend, Notification, NotificationPreference, PushSubscription
from .push import send_push
from .services import notify, notify_milestone
from .views import digest_pixel_token, digest_unsubscribe_token


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def org(db):
    return Organization.objects.create(slug="acme", name="Acme", status=Organization.Status.LIVE)


@pytest.fixture
def owner(db, org):
    user = User.objects.create_user(username="owner", email="owner@example.com", password="x")
    OrgMembership.objects.create(org=org, user=user, role=OrgMembership.Role.OWNER)
    return user


# --- notify(): 6h aggregation window + engagement-preference gating ---


@pytest.mark.django_db
def test_notify_aggregates_within_window(owner):
    first = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t1", body="b1")
    second = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t2", body="b2")

    assert first.id == second.id
    assert Notification.objects.filter(user=owner, aggregate_key="k1").count() == 1
    second.refresh_from_db()
    assert second.title == "t2"


@pytest.mark.django_db
def test_notify_creates_new_row_outside_window(owner):
    first = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t1", body="b1")
    Notification.objects.filter(pk=first.pk).update(updated_at=timezone.now() - timedelta(hours=7))

    second = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t2", body="b2")

    assert second.id != first.id
    assert Notification.objects.filter(user=owner, aggregate_key="k1").count() == 2


@pytest.mark.django_db
def test_notify_creates_new_row_if_previous_was_read(owner):
    first = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t1", body="b1")
    first.read_at = timezone.now()
    first.save(update_fields=["read_at"])

    second = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t2", body="b2")

    assert second.id != first.id


@pytest.mark.django_db
def test_notify_respects_engagement_preference_off(owner):
    NotificationPreference.objects.create(user=owner, inapp_engagement=False)

    result = notify(owner, kind=Notification.Kind.REACTION, aggregate_key="k1", title="t", body="b")

    assert result is None
    assert not Notification.objects.filter(user=owner).exists()


@pytest.mark.django_db
def test_notify_verification_kind_ignores_engagement_preference(owner):
    NotificationPreference.objects.create(user=owner, inapp_engagement=False)

    result = notify(owner, kind=Notification.Kind.VERIFICATION, aggregate_key="k1", title="t", body="b")

    assert result is not None


# --- notify_milestone(): fire-once-forever idempotency ---


@pytest.mark.django_db
def test_notify_milestone_fires_once_ever(owner):
    first = notify_milestone(owner, aggregate_key="m1", title="t", body="b")
    second = notify_milestone(owner, aggregate_key="m1", title="t2", body="b2")

    assert first is not None
    assert second is None
    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key="m1"
    ).count() == 1


@pytest.mark.django_db
def test_notify_milestone_ignores_engagement_preference(owner):
    NotificationPreference.objects.create(user=owner, inapp_engagement=False)

    result = notify_milestone(owner, aggregate_key="m1", title="t", body="b")

    assert result is not None


@pytest.mark.django_db
def test_notify_milestone_stores_suggestion_payload(owner):
    n = notify_milestone(
        owner, aggregate_key="m1", title="t", body="b", suggestion_title="ST", suggestion_body="SB"
    )

    assert n.payload == {"suggestion_title": "ST", "suggestion_body": "SB"}


# --- milestone triggers ---


@pytest.mark.django_db
def test_follower_milestone_fires_only_at_exact_threshold(org, owner):
    users = [User.objects.create_user(username=f"follower{i}", password="x") for i in range(50)]
    OrgFollow.objects.bulk_create([OrgFollow(org=org, user=u) for u in users[:49]])

    check_follower_milestone(org)
    assert not Notification.objects.filter(kind=Notification.Kind.MILESTONE).exists()

    OrgFollow.objects.create(org=org, user=users[49])
    check_follower_milestone(org)

    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key=f"milestone:followers:{org.id}:50"
    ).exists()

    check_follower_milestone(org)  # repeat call at same count doesn't duplicate
    assert Notification.objects.filter(kind=Notification.Kind.MILESTONE).count() == 1


@pytest.mark.django_db
def test_credibility_level_milestone_fires_on_increase_only(org, owner):
    check_credibility_level_milestone(org, previous_level=0, new_level=0)
    assert not Notification.objects.filter(kind=Notification.Kind.MILESTONE).exists()

    check_credibility_level_milestone(org, previous_level=0, new_level=1)
    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key=f"milestone:credibility:{org.id}:1"
    ).exists()

    check_credibility_level_milestone(org, previous_level=2, new_level=1)  # a drop never fires
    assert Notification.objects.filter(kind=Notification.Kind.MILESTONE).count() == 1


@pytest.mark.django_db
def test_round_closed_milestone(org, owner):
    round_ = FundraiseRound.objects.create(
        org=org, stage=FundraiseRound.Stage.SEED, raised_amount=100000, is_open=False
    )

    check_round_closed_milestone(org, round_)

    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key=f"milestone:round_closed:{round_.id}"
    ).exists()


@pytest.mark.django_db
def test_first_post_milestone_fires_only_on_first(org, owner):
    Activity.objects.create(org=org, kind=Activity.Kind.NEWS, title="p1", occurred_at=timezone.now())
    check_first_post_milestone(org)

    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key=f"milestone:first_post:{org.id}"
    ).exists()

    Activity.objects.create(org=org, kind=Activity.Kind.NEWS, title="p2", occurred_at=timezone.now())
    check_first_post_milestone(org)
    assert Notification.objects.filter(kind=Notification.Kind.MILESTONE).count() == 1


@pytest.mark.django_db
def test_anniversary_milestone_fires_only_on_exact_date_after_a_year(owner):
    org = Organization.objects.create(slug="anniv", name="Anniv Co", status=Organization.Status.LIVE)
    OrgMembership.objects.create(org=org, user=owner, role=OrgMembership.Role.OWNER)
    Organization.objects.filter(pk=org.pk).update(
        created_at=timezone.make_aware(timezone.datetime(2024, 7, 10))
    )
    org.refresh_from_db()

    check_org_anniversary_milestone(org, date(2025, 7, 9))
    assert not Notification.objects.filter(kind=Notification.Kind.MILESTONE).exists()

    check_org_anniversary_milestone(org, date(2025, 7, 10))
    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key=f"milestone:anniversary:{org.id}:1"
    ).exists()

    check_org_anniversary_milestone(org, date(2025, 7, 10))  # same day again doesn't duplicate
    assert Notification.objects.filter(kind=Notification.Kind.MILESTONE).count() == 1


@pytest.mark.django_db
def test_check_milestones_command_checks_anniversaries_for_today(owner):
    org = Organization.objects.create(slug="cmd-anniv", name="Cmd Co", status=Organization.Status.LIVE)
    OrgMembership.objects.create(org=org, user=owner, role=OrgMembership.Role.OWNER)
    today = timezone.localdate()
    Organization.objects.filter(pk=org.pk).update(
        created_at=timezone.make_aware(timezone.datetime(today.year - 1, today.month, today.day))
    )

    call_command("check_milestones")

    assert Notification.objects.filter(
        user=owner, kind=Notification.Kind.MILESTONE, aggregate_key=f"milestone:anniversary:{org.id}:1"
    ).exists()


# --- preferences + digest views ---


@pytest.mark.django_db
def test_preferences_get_defaults_and_patch(api, owner):
    api.force_authenticate(owner)

    res = api.get("/api/notifications/preferences/")
    assert res.status_code == 200
    assert res.data == {
        "digest_email": True,
        "inapp_engagement": True,
        "push_enabled": False,
        "newsletter_opt_in": False,  # marketing needs consent: off until turned on
    }

    res = api.patch("/api/notifications/preferences/", {"inapp_engagement": False}, format="json")
    assert res.status_code == 200
    assert res.data == {
        "digest_email": True,
        "inapp_engagement": False,
        "push_enabled": False,
        "newsletter_opt_in": False,
    }
    assert NotificationPreference.objects.get(user=owner).inapp_engagement is False


@pytest.mark.django_db
def test_notification_list_includes_milestone_payload(api, owner):
    notify_milestone(owner, aggregate_key="m1", title="t", body="b", suggestion_title="ST", suggestion_body="SB")
    api.force_authenticate(owner)

    res = api.get("/api/notifications/")

    assert res.status_code == 200
    assert res.data["items"][0]["payload"] == {"suggestion_title": "ST", "suggestion_body": "SB"}


@pytest.mark.django_db
def test_digest_unsubscribe_with_valid_token(api, owner):
    pref = NotificationPreference.objects.create(user=owner, digest_email=True)
    token = digest_unsubscribe_token(owner.id)

    res = api.get(f"/api/notifications/digest/unsubscribe/?token={token}")

    assert res.status_code == 200
    pref.refresh_from_db()
    assert pref.digest_email is False


@pytest.mark.django_db
def test_digest_unsubscribe_with_invalid_token(api):
    res = api.get("/api/notifications/digest/unsubscribe/?token=garbage")
    assert res.status_code == 400


@pytest.mark.django_db
def test_digest_pixel_marks_opened(api, owner):
    send = DigestSend.objects.create(user=owner)
    token = digest_pixel_token(send.id)

    res = api.get(f"/api/notifications/digest/pixel.gif?token={token}")

    assert res.status_code == 200
    assert res["Content-Type"] == "image/gif"
    send.refresh_from_db()
    assert send.opened_at is not None


@pytest.mark.django_db
def test_digest_pixel_with_invalid_token_still_returns_gif(api):
    res = api.get("/api/notifications/digest/pixel.gif?token=garbage")
    assert res.status_code == 200
    assert res["Content-Type"] == "image/gif"


# --- weekly digest command: the non-negotiable zero-signal rule ---


@pytest.mark.django_db
def test_send_weekly_digest_skips_zero_signal_week(settings, owner, org):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

    call_command("send_weekly_digest")

    assert len(mail.outbox) == 0
    assert DigestSend.objects.count() == 0


@pytest.mark.django_db
def test_send_weekly_digest_sends_when_there_is_signal(settings, owner, org):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    OrgFollow.objects.create(org=org, user=User.objects.create_user(username="follower1", password="x"))

    call_command("send_weekly_digest")

    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == [owner.email]
    assert DigestSend.objects.filter(user=owner).count() == 1
    html_body = mail.outbox[0].alternatives[0][0]
    assert "unsubscribe" in html_body.lower()
    assert "pixel.gif" in html_body
    assert "beedero" in html_body.lower()
    assert "#f9de4a" in html_body
    assert "Open workspace" in html_body


@pytest.mark.django_db
def test_send_weekly_digest_respects_unsubscribe_preference(settings, owner, org):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    NotificationPreference.objects.create(user=owner, digest_email=False)
    OrgFollow.objects.create(org=org, user=User.objects.create_user(username="follower2", password="x"))

    call_command("send_weekly_digest")

    assert len(mail.outbox) == 0


# --- personal digest command: real signal only, never a fabricated metric ---


@pytest.fixture
def investor_person(db):
    user = User.objects.create_user(
        username="investor-person", email="investor-person@example.com", password="x"
    )
    InvestorProfile.objects.create(user=user, full_name="Jane Doe", headline="Founder", country="PT")
    return user


@pytest.mark.django_db
def test_send_personal_digest_skips_zero_signal_week(settings, investor_person):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

    call_command("send_personal_digest")

    assert len(mail.outbox) == 0
    assert DigestSend.objects.filter(user=investor_person).count() == 0


@pytest.mark.django_db
def test_send_personal_digest_sends_on_verified_investor_view_only(settings, investor_person):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    verified_investor = User.objects.create_user(
        username="verified-investor", email="verified-investor@example.com", password="x"
    )
    InvestorProfile.objects.create(user=verified_investor, is_verified=True)
    PersonProfileView.objects.create(subject=investor_person, viewer=verified_investor)

    call_command("send_personal_digest")

    assert len(mail.outbox) == 1
    text_body = mail.outbox[0].body
    assert "1 verified investor viewed your profile" in text_body
    assert "new verified fact" not in text_body


@pytest.mark.django_db
def test_send_personal_digest_sends_on_new_verified_fact_only(settings, investor_person):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    org = Organization.objects.create(slug="acme-digest", name="Acme", status=Organization.Status.LIVE)
    Affiliation.objects.create(
        user=investor_person,
        org=org,
        role=RoleType.ADVISOR,
        started_on=date(2024, 1, 1),
        status=Affiliation.Status.VERIFIED,
        verified_at=timezone.now(),
        created_by=investor_person,
    )

    call_command("send_personal_digest")

    assert len(mail.outbox) == 1
    text_body = mail.outbox[0].body
    assert "1 new verified fact joined your journey" in text_body
    assert "viewed your profile" not in text_body


@pytest.mark.django_db
def test_send_personal_digest_respects_unsubscribe_preference(settings, investor_person):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    NotificationPreference.objects.create(user=investor_person, digest_email=False)
    verified_investor = User.objects.create_user(
        username="verified-investor2", email="verified-investor2@example.com", password="x"
    )
    InvestorProfile.objects.create(user=verified_investor, is_verified=True)
    PersonProfileView.objects.create(subject=investor_person, viewer=verified_investor)

    call_command("send_personal_digest")

    assert len(mail.outbox) == 0


def _person(username, *, verified=True, internal=False, active=True):
    user = User.objects.create_user(username=username, email=f"{username}@example.com", password="x")
    if verified:
        user.email_verified_at = timezone.now()
    user.is_internal = internal
    user.is_active = active
    user.save()
    return user


@pytest.mark.django_db
def test_profile_reminder_goes_to_people_under_halfway_and_names_what_is_missing(settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    early = _person("early")
    InvestorProfile.objects.create(user=early, full_name="Ana Costa", handle="ana")
    done = _person("done")
    unlock(done)

    call_command("send_profile_reminder")

    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == ["early@example.com"]
    assert message.subject == "Your Beedero profile is still under halfway"
    assert "Who you are" in message.body
    assert "Ana, your" in message.body
    html_body = message.alternatives[0][0]
    assert "Finish my profile" in html_body
    assert "Unsubscribe from weekly emails" in html_body


@pytest.mark.django_db
def test_profile_reminder_skips_people_who_opted_out_or_are_not_real_members(settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    opted_out = _person("quiet")
    InvestorProfile.objects.create(user=opted_out, full_name="Quiet Person", handle="quiet")
    NotificationPreference.objects.create(user=opted_out, digest_email=False)
    staff = _person("staff", internal=True)
    InvestorProfile.objects.create(user=staff, full_name="Staff Person", handle="staff")
    gone = _person("gone", active=False)
    InvestorProfile.objects.create(user=gone, full_name="Gone Person", handle="gone")

    call_command("send_profile_reminder")

    assert len(mail.outbox) == 0


class _Body:
    def __init__(self, payload):
        self.payload = payload

    def read(self):
        return json.dumps(self.payload).encode()

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


@pytest.mark.django_db
def test_a_phone_token_is_sent_through_expo_and_a_dead_one_is_dropped(owner, monkeypatch):
    PushSubscription.objects.create(user=owner, token="ExponentPushToken[live]")
    PushSubscription.objects.create(user=owner, token="ExponentPushToken[gone]")
    seen = {}

    def urlopen(request, timeout=10):
        seen["body"] = json.loads(request.data.decode())
        return _Body(
            {
                "data": [
                    {"status": "ok"},
                    {"status": "error", "details": {"error": "DeviceNotRegistered"}},
                ]
            }
        )

    monkeypatch.setattr("notifications.push.urllib.request.urlopen", urlopen)
    send_push(owner, title="New message", body="Ana wrote", link="/messages")
    assert [item["to"] for item in seen["body"]] == ["ExponentPushToken[live]", "ExponentPushToken[gone]"]
    assert seen["body"][0]["data"] == {"link": "/messages"}
    assert list(PushSubscription.objects.filter(user=owner).values_list("token", flat=True)) == [
        "ExponentPushToken[live]"
    ]
