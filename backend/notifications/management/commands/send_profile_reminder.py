"""Weekly note to people whose profile is still under halfway.

The ladder (accounts/ladder.py) is eight rungs. Four of them — the ones only
the person can do — are exactly 50%. Anyone below that gets one email a week
naming what is still missing, until they cross it. People who opted out of
weekly email (`digest_email`) are left alone, same as the other Monday mail.
"""

import sentry_sdk
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.core.management.base import BaseCommand
from django.utils.html import escape

from accounts.ladder import verification_ladder
from accounts.models import InvestorProfile
from beedero.email_brand import frontend_url, unsubscribe_link, wrap_email
from notifications.models import DigestSend, NotificationPreference
from notifications.views import digest_pixel_token, digest_unsubscribe_token

YOU_BAND = "you"


def _first_name(profile) -> str:
    name = (profile.full_name or "").strip()
    return name.split()[0] if name else ""


def missing_steps(ladder: dict) -> list[dict]:
    """The unfinished rungs the person can do alone. Finishing them is 50%."""
    return [rung for rung in ladder["rungs"] if rung["band"] == YOU_BAND and not rung["done"]]


class Command(BaseCommand):
    help = "Emails people whose profile is still under 50%, once a week."

    def handle(self, *args, **options):
        sent = 0
        profiles = InvestorProfile.objects.filter(user__is_active=True, user__is_internal=False).select_related(
            "user"
        )
        for profile in profiles:
            user = profile.user
            if not user.email:
                continue
            opted_out = (
                NotificationPreference.objects.filter(user=user)
                .values_list("digest_email", flat=True)
                .first()
            )
            if opted_out is False:
                continue

            ladder = verification_ladder(profile)
            if ladder["percent"] >= 50:
                continue
            steps = missing_steps(ladder)
            if not steps:
                continue

            digest_send = DigestSend.objects.create(user=user)
            unsub_url = (
                f"{settings.BACKEND_URL}/api/notifications/digest/unsubscribe/"
                f"?token={digest_unsubscribe_token(user.id)}"
            )
            pixel_url = (
                f"{settings.BACKEND_URL}/api/notifications/digest/pixel.gif"
                f"?token={digest_pixel_token(digest_send.id)}"
            )
            profile_url = frontend_url("profile")
            name = _first_name(profile)
            greeting = f"{name}, your" if name else "Your"
            lines = [f"{step['label']} — {step['hint']}" for step in steps]
            text_body = (
                f"{greeting} Beedero profile is at {ladder['percent']}%. "
                "The first half is yours to finish.\n\n"
                "Still to do:\n"
                + "\n".join(f"- {line}" for line in lines)
                + "\n\nWe stop writing once you are halfway.\n\n"
                + f"Finish your profile: {profile_url}\n\n"
                + f"Unsubscribe from weekly emails: {unsub_url}\n"
            )
            list_html = (
                '<ul style="margin:0 0 16px;padding:0 0 0 18px">'
                + "".join(
                    f'<li style="margin:0 0 8px;font-size:15px;line-height:1.5">{escape(line)}</li>'
                    for line in lines
                )
                + "</ul>"
                + '<p style="margin:0;color:#3f3f46">We stop writing once you are halfway.</p>'
            )
            html_body = wrap_email(
                eyebrow="Your profile",
                title=f"{greeting} profile is at {ladder['percent']}%.",
                body_html=(
                    '<p style="margin:0 0 16px">The first half is yours to finish.</p>' + list_html
                ),
                cta_label="Finish my profile",
                cta_href=profile_url,
                footer_html=unsubscribe_link(unsub_url, "Unsubscribe from weekly emails"),
                pixel_url=pixel_url,
            )
            message = EmailMultiAlternatives(
                "Your Beedero profile is still under halfway",
                text_body,
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
            )
            message.attach_alternative(html_body, "text/html")
            try:
                message.send()
                sent += 1
            except Exception as exc:
                sentry_sdk.capture_exception(exc)

        self.stdout.write(self.style.SUCCESS(f"Sent {sent} profile reminder(s)."))
