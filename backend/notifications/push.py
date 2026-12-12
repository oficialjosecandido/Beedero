"""Push to a person's devices. Optional: a missing Firebase account only
skips the website's tokens. Phone tokens go through Expo's push service,
which is what the iOS and Android app registers.

Push is a progressive enhancement on top of in-app notifications, not core
infra like email (see beedero/settings.py)."""

import json
import urllib.error
import urllib.request

import sentry_sdk

from beedero.firebase import get_firebase_app

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"


def _is_expo(token: str) -> bool:
    return token.startswith("ExponentPushToken[") or token.startswith("ExpoPushToken[")


def _drop(tokens: list[str]) -> None:
    if not tokens:
        return
    from .models import PushSubscription

    PushSubscription.objects.filter(token__in=tokens).delete()


def _send_expo(tokens: list[str], *, title: str, body: str, link: str) -> None:
    stale: list[str] = []
    for start in range(0, len(tokens), 100):
        batch = tokens[start : start + 100]
        messages = [
            {
                "to": token,
                "title": title,
                "body": body,
                "sound": "default",
                "data": {"link": link} if link else {},
            }
            for token in batch
        ]
        request = urllib.request.Request(
            EXPO_PUSH_URL,
            data=json.dumps(messages).encode(),
            headers={"Accept": "application/json", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                payload = json.loads(response.read().decode())
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError):
            sentry_sdk.capture_exception()
            continue
        for token, result in zip(batch, payload.get("data") or []):
            if not isinstance(result, dict) or result.get("status") != "error":
                continue
            if (result.get("details") or {}).get("error") == "DeviceNotRegistered":
                stale.append(token)
    _drop(stale)


def _send_fcm(tokens: list[str], *, title: str, body: str, link: str) -> None:
    app = get_firebase_app()
    if app is None:
        return

    from firebase_admin import messaging

    message = messaging.MulticastMessage(
        tokens=tokens,
        notification=messaging.Notification(title=title, body=body),
        webpush=messaging.WebpushConfig(
            fcm_options=messaging.WebpushFCMOptions(link=link) if link else None,
            notification=messaging.WebpushNotification(icon="/icons/icon-192.png"),
        ),
        data={"link": link} if link else None,
    )
    try:
        response = messaging.send_each_for_multicast(message)
    except Exception:
        sentry_sdk.capture_exception()
        return
    if not response.failure_count:
        return
    stale = []
    for token, result in zip(tokens, response.responses):
        if result.success:
            continue
        code = getattr(result.exception, "code", "")
        if code in ("NOT_FOUND", "UNREGISTERED", "INVALID_ARGUMENT", "SENDER_ID_MISMATCH"):
            stale.append(token)
    _drop(stale)


def send_push(user, *, title: str, body: str, link: str = ""):
    from .models import PushSubscription

    tokens = list(PushSubscription.objects.filter(user=user).values_list("token", flat=True))
    if not tokens:
        return
    expo = [token for token in tokens if _is_expo(token)]
    web = [token for token in tokens if token not in expo]
    if expo:
        _send_expo(expo, title=title, body=body, link=link)
    if web:
        _send_fcm(web, title=title, body=body, link=link)
