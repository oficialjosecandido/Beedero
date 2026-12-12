"""In-app notifications — single emitter for engagement events."""

from django.conf import settings
from django.db import models


class Notification(models.Model):
    class Kind(models.TextChoices):
        REACTION = "reaction"
        COMMENT = "comment"
        FOLLOWER = "follower"
        INTEREST = "interest"
        VERIFICATION = "verification"
        PROFILE_VIEWS = "profile_views"
        MILESTONE = "milestone"
        PIPELINE = "pipeline"
        CONNECTION_REQUEST = "connection_request"
        CONNECTION_ACCEPTED = "connection_accepted"
        MENTION = "mention"
        BROADCAST = "broadcast"
        MESSAGE = "message"
        JOB_APPLICATION = "job_application"
        APPLICATION_INTEREST = "application_interest"
        JOB_EXPIRING = "job_expiring"
        AFFILIATION_REQUEST = "affiliation_request"
        AFFILIATION_UPDATE = "affiliation_update"
        INVESTMENT_REQUEST = "investment_request"
        INVESTMENT_UPDATE = "investment_update"
        COFOUNDER_MATCH = "cofounder_match"
        BILLING = "billing"
        MODERATION = "moderation"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, related_name="notifications", on_delete=models.CASCADE
    )
    kind = models.CharField(max_length=20, choices=Kind.choices)
    aggregate_key = models.CharField(max_length=120, db_index=True)
    title = models.CharField(max_length=200)
    body = models.TextField()
    link = models.CharField(max_length=300, blank=True, default="")
    # Milestone-only: a suggested post the user can copy into the composer
    # and publish manually — never auto-published (doc §5).
    payload = models.JSONField(default=dict, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [models.Index(fields=["user", "-updated_at"])]

    def __str__(self):
        return f"{self.user_id}: {self.title}"


class NotificationPreference(models.Model):
    """Two booleans (doc §2) — no per-type matrix in the MVP."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, related_name="notification_preference", on_delete=models.CASCADE
    )
    digest_email = models.BooleanField(default=True)
    inapp_engagement = models.BooleanField(default=True)
    # False by default: unlike the other two prefs, this one can't actually
    # do anything until the user grants browser notification permission and
    # a PushSubscription is registered (see lib/push.ts's requestPushToken).
    # Defaulting True made the toggle render pre-checked with no subscription
    # behind it, so users never clicked it and never got the permission
    # prompt at all.
    push_enabled = models.BooleanField(default=False)
    # The Beedero newsletter is marketing, so it needs consent (Privacy §2.6):
    # off until the person turns it on, with the moment recorded. Service
    # announcements (terms, pricing, security) don't depend on it.
    newsletter_opt_in = models.BooleanField(default=False)
    newsletter_opt_in_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"prefs for {self.user_id}"


class PushSubscription(models.Model):
    """One row per device. The website stores an FCM token; the phone app
    stores an Expo push token. A person may have several. A token that the
    provider says is dead is removed, not only on an explicit opt-out."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, related_name="push_subscriptions", on_delete=models.CASCADE
    )
    token = models.CharField(max_length=255, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=["user"])]

    def __str__(self):
        return f"push token for {self.user_id}"


class NotificationBroadcast(models.Model):
    """Admin-triggered notification. Saving a new one immediately sends the
    underlying Notification (and push, per each recipient's preference) —
    this model doubles as the send trigger and the audit log of what was
    sent, to whom, and by whom. Never re-sent on edit (see admin.py)."""

    title = models.CharField(max_length=200)
    body = models.TextField()
    link = models.CharField(max_length=300, blank=True, default="")
    target_all = models.BooleanField(
        default=True,
        verbose_name="Send to all users",
        help_text="If checked, ignores the user selection below and sends to every active user.",
    )
    users = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        blank=True,
        related_name="received_broadcasts",
        help_text="Only used when 'Send to all users' is unchecked.",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    sent_count = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class DigestSend(models.Model):
    """One row per weekly digest email sent — backs the open-tracking pixel."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, related_name="digest_sends", on_delete=models.CASCADE)
    sent_at = models.DateTimeField(auto_now_add=True)
    opened_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["user", "-sent_at"])]
