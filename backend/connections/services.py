"""No open messaging between strangers, no exceptions (doc: "sem exceções —
nem investidores verificados"). First contact is always a connection
request with an optional note. When a note is sent, it opens the thread
immediately so both people see it in Messages; further replies still wait
for accept (`can_message_directly`). Mirrors messaging/services.py's
plain-function, @transaction.atomic-on-writes convention."""

import logging
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import Http404
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, ValidationError

from beedero.ratelimit import enforce_rate_limit
from messaging.models import Message
from messaging.services import get_or_create_conversation, is_blocked, send_message
from notifications.models import Notification
from notifications.services import notify

from .models import Connection, ConnectionRequest

logger = logging.getLogger(__name__)

# The spec's 4-tier reputation system, mapped onto real signals: there is no
# identity-verification flag distinct from investor verification today, so
# email verification stands in for "verified_identity". It now only ranks
# requests and labels people; how many requests a day someone may send comes
# from the ladder (LADDER_REQUEST_LIMITS below).
NEW_ACCOUNT_WINDOW = timedelta(days=7)


def reputation_tier(user) -> str:
    profile = getattr(user, "investorprofile", None)
    if profile and profile.is_verified:
        return "verified_investor"
    if user.is_email_verified:
        return "verified_identity"
    if timezone.now() - user.date_joined < NEW_ACCOUNT_WINDOW:
        return "unverified_new"
    return "unverified"


# Requests per day by how far up the ladder the sender is (accounts/ladder.py).
# Anyone with a profile can reach out; higher rungs raise the daily cap.
LADDER_REQUEST_LIMITS = {
    "base": 5,
    "unlocked": 5,
    "first_connection": 10,
    "confirmed": 20,
    "beedero_verified": 50,
}


def daily_request_limit(user) -> int:
    from accounts.ladder import verification_ladder

    profile = getattr(user, "investorprofile", None)
    if profile is None:
        return LADDER_REQUEST_LIMITS["base"]
    ladder = verification_ladder(profile)
    done = {rung["key"] for rung in ladder["rungs"] if rung["done"]}
    for key in ("beedero_verified", "confirmed", "first_connection"):
        if key in done:
            return LADDER_REQUEST_LIMITS[key]
    return LADDER_REQUEST_LIMITS["base"]


class ProfileLocked(PermissionDenied):
    """Kept for older clients that still handle `code: profile_locked`.
    Connect no longer depends on the ladder gate."""

    default_code = "profile_locked"


def ensure_can_reach_out(user) -> None:
    """Connect is open for any signed-in member — ladder progress only
    raises the daily request cap, it does not block sending."""
    return


# Numeric form of reputation_tier() — lower is more credible. Shared so
# every place that needs to rank/sort people by reputation (pending
# request sorting, the connections list) uses the same ranking.
_TIER_RANK = {"verified_investor": 0, "verified_identity": 1, "unverified": 2, "unverified_new": 3}


def credibility_weight(user) -> int:
    return _TIER_RANK[reputation_tier(user)]


def are_connected(user_a, user_b) -> bool:
    if user_a.id == user_b.id:
        return False
    first, second = sorted([user_a, user_b], key=lambda u: u.id)
    return Connection.objects.filter(user_one=first, user_two=second).exists()


def connected_user_ids(user):
    """The other party's id for every one of `user`'s connections. Used
    wherever a "people I follow" signal used to live (feed inclusion,
    recommendation exclusion) — people are connected with, not followed."""
    connections = Connection.objects.filter(Q(user_one=user) | Q(user_two=user))
    return [c.user_two_id if c.user_one_id == user.id else c.user_one_id for c in connections]


def remove_connection(user, connection_id) -> None:
    connection = Connection.objects.filter(pk=connection_id).first()
    if connection is None or user.id not in (connection.user_one_id, connection.user_two_id):
        raise Http404
    connection.delete()


def can_message_directly(sender, recipient) -> bool:
    if sender is None or recipient is None or sender.id == recipient.id:
        return False
    if is_blocked(sender, recipient):
        return False
    return are_connected(sender, recipient)


def connection_status(viewer, other) -> str:
    if viewer is None or other is None or viewer.id == other.id:
        return "none"
    if are_connected(viewer, other):
        return "connected"
    pending = ConnectionRequest.objects.filter(
        Q(requester=viewer, recipient=other) | Q(requester=other, recipient=viewer),
        status=ConnectionRequest.Status.PENDING,
    ).first()
    if pending is None:
        return "none"
    return "pending_sent" if pending.requester_id == viewer.id else "pending_received"


@transaction.atomic
def send_request(requester, recipient, note="") -> ConnectionRequest:
    if requester.id == recipient.id:
        raise ValidationError({"recipient_id": "You can't send a connection request to yourself."})
    if is_blocked(requester, recipient):
        raise PermissionDenied("You can't contact this user.")
    if are_connected(requester, recipient):
        raise ValidationError({"recipient_id": "You're already connected."})
    existing = ConnectionRequest.objects.filter(
        Q(requester=requester, recipient=recipient) | Q(requester=recipient, recipient=requester),
        status=ConnectionRequest.Status.PENDING,
    ).first()
    if existing is not None:
        raise ValidationError({"recipient_id": "There's already a pending request between you."})

    ensure_can_reach_out(requester)
    limit = daily_request_limit(requester)
    enforce_rate_limit(
        f"connection-request:{requester.id}",
        limit=limit,
        window_seconds=86400,
        detail=(
            f"You've already sent {limit} connection requests today. "
            "Come back tomorrow to send more."
        ),
    )

    # The existence check above is check-then-create, so two concurrent
    # requests between the same pair can both pass it before either commits.
    # The nested atomic() gives the INSERT its own savepoint (mirrors
    # orgs/create_flow.py::create_organization) so a uniq_pending_connection_request
    # collision only unwinds this insert instead of poisoning the request's
    # outer transaction.
    cleaned_note = (note or "").strip()
    try:
        with transaction.atomic():
            request = ConnectionRequest.objects.create(
                requester=requester, recipient=recipient, note=cleaned_note
            )
            # A note opens the thread immediately so Ask to connect shows up in
            # Messages for both people. Further replies still need accept.
            if cleaned_note:
                conversation = get_or_create_conversation(requester, recipient)
                send_message(conversation, requester, cleaned_note, notify_recipient=False)
    except IntegrityError:
        logger.warning(
            "Duplicate connection request race: requester=%s recipient=%s", requester.id, recipient.id
        )
        raise ValidationError({"recipient_id": "There's already a pending request between you."}) from None
    notify(
        recipient,
        kind=Notification.Kind.CONNECTION_REQUEST,
        aggregate_key=f"connection_request:{request.id}",
        title="New connection request",
        body=(
            f"{_display_name(requester)}: {cleaned_note}"
            if cleaned_note
            else f"{_display_name(requester)} wants to connect with you."
        ),
        link="/messages" if cleaned_note else "/connections",
    )
    return request


@transaction.atomic
def accept_request(req: ConnectionRequest, by):
    """Returns (connection, conversation). Opens the DM thread on accept; a
    note already posted at send time is not duplicated."""
    if req.status != ConnectionRequest.Status.PENDING:
        raise ValidationError("This request is no longer pending.")
    if by.id != req.recipient_id:
        raise PermissionDenied("Only the recipient can accept this request.")

    req.status = ConnectionRequest.Status.ACCEPTED
    req.responded_at = timezone.now()
    req.save(update_fields=["status", "responded_at"])

    first, second = sorted([req.requester, req.recipient], key=lambda u: u.id)
    connection, _ = Connection.objects.get_or_create(user_one=first, user_two=second)

    conversation = get_or_create_conversation(req.requester, req.recipient)
    if req.note:
        already = Message.objects.filter(
            conversation=conversation, sender_id=req.requester_id, body=req.note
        ).exists()
        if not already:
            # Legacy requests: note lived only on the request until accept.
            send_message(conversation, req.requester, req.note, notify_recipient=False)

    notify(
        req.requester,
        kind=Notification.Kind.CONNECTION_ACCEPTED,
        aggregate_key=f"connection_accepted:{req.id}",
        title="Connection accepted",
        body=f"{_display_name(req.recipient)} accepted your connection request.",
        link="/messages",
    )
    return connection, conversation


@transaction.atomic
def withdraw_request(req: ConnectionRequest, by) -> None:
    """Unsend a pending request. Deleted rather than status-flagged: a
    withdrawn request should leave no trace for the recipient (the
    notification goes with it) and should not keep occupying
    uniq_pending_connection_request, so the requester can try again later."""
    if req.status != ConnectionRequest.Status.PENDING:
        raise ValidationError("This request is no longer pending.")
    if by.id != req.requester_id:
        raise PermissionDenied("Only the requester can withdraw this request.")
    Notification.objects.filter(
        user_id=req.recipient_id, aggregate_key=f"connection_request:{req.id}"
    ).delete()
    req.delete()


def decline_request(req: ConnectionRequest, by) -> None:
    if req.status != ConnectionRequest.Status.PENDING:
        raise ValidationError("This request is no longer pending.")
    if by.id != req.recipient_id:
        raise PermissionDenied("Only the recipient can decline this request.")
    req.status = ConnectionRequest.Status.DECLINED
    req.responded_at = timezone.now()
    req.save(update_fields=["status", "responded_at"])


def _display_name(user) -> str:
    profile = getattr(user, "investorprofile", None)
    if profile and profile.full_name:
        return profile.full_name
    return user.email.split("@", 1)[0]
