import logging

from django.conf import settings
from django.core.mail import send_mail
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import ClubApplication
from .serializers import ClubApplicationSerializer

logger = logging.getLogger(__name__)


class OlisipoApplyView(APIView):
    """POST /api/club/olisipo/apply/ — public application to the Lisbon club.

    Unauthenticated on purpose: the landing form is how someone who is not
    yet a member applies. Creating the Beedero profile is a separate step on
    the frontend (the emailed sign-in code). This endpoint only stores the
    application so the host can review it.
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = ClubApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        application, created = ClubApplication.objects.update_or_create(
            email=data["email"],
            defaults={
                "full_name": data["full_name"],
                "company": data["company"],
                "linkedin_url": data.get("linkedin_url") or "",
                "note": data["note"],
            },
        )
        _notify_host(application, created=created)
        return Response(
            {"ok": True, "created": created},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


def _notify_host(application: ClubApplication, *, created: bool) -> None:
    recipient = getattr(settings, "CLUB_APPLICATION_EMAIL", "") or "contact@beedero.com"
    if not recipient:
        return
    verb = "New" if created else "Updated"
    body = (
        f"{verb} Olisipo application\n\n"
        f"Name: {application.full_name}\n"
        f"Email: {application.email}\n"
        f"Company: {application.company}\n"
        f"LinkedIn: {application.linkedin_url or '—'}\n\n"
        f"{application.note}\n"
    )
    try:
        send_mail(
            f"Olisipo — {verb.lower()} application from {application.full_name}",
            body,
            settings.DEFAULT_FROM_EMAIL or recipient,
            [recipient],
            fail_silently=True,
        )
    except Exception:
        logger.exception("Could not email the host about an Olisipo application")
