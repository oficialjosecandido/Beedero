import pytest
from django.utils.dateparse import parse_datetime
from rest_framework.test import APIClient

from accounts.models import User
from orgs.constants import SectionKind
from orgs.models import Activity, OrgFollow, Organization


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def org(db):
    return Organization.objects.create(slug="acme", name="Acme", status=Organization.Status.LIVE)


@pytest.fixture
def viewer(db, org):
    user = User.objects.create_user(username="viewer", password="x")
    OrgFollow.objects.create(org=org, user=user)
    return user


def _post(org, title, created_at_iso):
    when = parse_datetime(created_at_iso)
    activity = Activity.objects.create(
        org=org,
        kind=SectionKind.NEWS,
        title=title,
        occurred_at=when,
    )
    Activity.objects.filter(pk=activity.pk).update(created_at=when)
    activity.refresh_from_db()
    return activity


@pytest.mark.django_db
def test_feed_orders_newest_first(api, org, viewer):
    _post(org, "old", "2026-01-01T00:00:00Z")
    _post(org, "new", "2026-06-01T00:00:00Z")
    _post(org, "mid", "2026-03-01T00:00:00Z")

    api.force_authenticate(viewer)
    res = api.get("/api/feed/")
    assert res.status_code == 200
    titles = [item["value"]["title"] for item in res.data["items"]]
    assert titles == ["new", "mid", "old"]


@pytest.mark.django_db
def test_feed_pagination_covers_all_items_without_duplicates_or_gaps(api, org, viewer):
    for i in range(5):
        _post(org, f"post{i}", f"2026-01-0{i + 1}T00:00:00Z")

    api.force_authenticate(viewer)
    seen_titles = []
    cursor = None
    for _ in range(10):  # generous upper bound so a broken loop can't hang the suite
        url = "/api/feed/?limit=2"
        if cursor:
            url += f"&cursor={cursor}"
        res = api.get(url)
        assert res.status_code == 200
        seen_titles += [item["value"]["title"] for item in res.data["items"]]
        cursor = res.data["next_cursor"]
        if cursor is None:
            break

    assert seen_titles == ["post4", "post3", "post2", "post1", "post0"]


@pytest.mark.django_db
def test_feed_rejects_invalid_cursor(api, org, viewer):
    api.force_authenticate(viewer)
    res = api.get("/api/feed/?cursor=not-a-real-cursor")
    assert res.status_code == 400


@pytest.mark.django_db
def test_feed_clamps_limit(api, org, viewer):
    for i in range(3):
        _post(org, f"post{i}", f"2026-01-0{i + 1}T00:00:00Z")

    api.force_authenticate(viewer)
    res = api.get("/api/feed/?limit=999")
    assert res.status_code == 200
    assert len(res.data["items"]) == 3


@pytest.mark.django_db
def test_feed_includes_viewer_own_personal_posts(api, viewer):
    Activity.objects.create(
        author=viewer,
        org=None,
        kind="update",
        title="My update",
        body="Hello feed",
        occurred_at=parse_datetime("2026-06-01T00:00:00Z"),
    )

    api.force_authenticate(viewer)
    res = api.get("/api/feed/")
    assert res.status_code == 200
    assert len(res.data["items"]) == 1
    assert res.data["items"][0]["type"] == "person"
    assert res.data["items"][0]["value"]["title"] == "My update"


@pytest.mark.django_db
def test_feed_records_impression_once_per_viewer(api, org, viewer):
    activity = _post(org, "hello", "2026-01-01T00:00:00Z")

    api.force_authenticate(viewer)
    first = api.get("/api/feed/")
    assert first.status_code == 200
    activity.refresh_from_db()
    assert activity.feed_impression_count == 1

    second = api.get("/api/feed/")
    assert second.status_code == 200
    activity.refresh_from_db()
    assert activity.feed_impression_count == 1


@pytest.mark.django_db
def test_feed_does_not_count_author_own_post_as_impression(api, viewer):
    activity = Activity.objects.create(
        author=viewer,
        org=None,
        kind="update",
        title="Mine",
        body="",
        occurred_at=parse_datetime("2026-06-01T00:00:00Z"),
    )

    api.force_authenticate(viewer)
    res = api.get("/api/feed/")
    assert res.status_code == 200
    activity.refresh_from_db()
    assert activity.feed_impression_count == 0


@pytest.mark.django_db
def test_feed_reports_viewer_own_reaction(api, org, viewer):
    from social.models import Reaction

    reacted = _post(org, "reacted", "2026-01-02T00:00:00Z")
    _post(org, "untouched", "2026-01-01T00:00:00Z")
    Reaction.objects.create(activity=reacted, user=viewer, kind=Reaction.Kind.INSIGHT)

    api.force_authenticate(viewer)
    res = api.get("/api/feed/")
    assert res.status_code == 200
    by_title = {item["value"]["title"]: item["viewer_reaction"] for item in res.data["items"]}
    assert by_title["reacted"] == Reaction.Kind.INSIGHT
    assert by_title["untouched"] is None


@pytest.mark.django_db
def test_thin_feed_recommends_org_and_person_posts(api):
    """New accounts get recommended posts from people and orgs they can follow."""
    from accounts.testing import unlock
    from orgs.models import Visibility

    viewer = User.objects.create_user(username="newbie", password="x")
    other_org = Organization.objects.create(slug="opus", name="Opus", status=Organization.Status.LIVE)
    Activity.objects.create(
        org=other_org,
        kind=SectionKind.NEWS,
        title="Org rec",
        occurred_at=parse_datetime("2026-06-01T00:00:00Z"),
        visibility=Visibility.PUBLIC,
    )
    author = unlock(
        User.objects.create_user(username="author", password="x"),
        full_name="Ada Author",
        headline="Builder",
    )
    Activity.objects.create(
        author=author.user,
        org=None,
        kind="update",
        title="Person rec",
        body="Hello feed",
        occurred_at=parse_datetime("2026-06-02T00:00:00Z"),
        visibility=Visibility.PUBLIC,
    )

    api.force_authenticate(viewer)
    res = api.get("/api/feed/")
    assert res.status_code == 200
    by_title = {item["value"]["title"]: item for item in res.data["items"]}
    assert by_title["Org rec"]["is_suggested"] is True
    assert by_title["Org rec"]["type"] == "org"
    assert by_title["Person rec"]["is_suggested"] is True
    assert by_title["Person rec"]["type"] == "person"
