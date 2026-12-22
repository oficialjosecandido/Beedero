"""
Django settings for beedero project.
"""

import os
from pathlib import Path
from urllib.parse import urlparse

import dj_database_url
import sentry_sdk
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv
from sentry_sdk.integrations.django import DjangoIntegration

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY must be set — there is no insecure fallback."
    )

# Safe default: production. Dev opts in explicitly with DJANGO_DEBUG=true.
DEBUG = os.environ.get("DJANGO_DEBUG", "false").lower() == "true"

# Separate Sentry project from the frontend's — own DSN, own env var. No-op
# (SDK never initializes) until SENTRY_DSN is set, so it's safe to leave
# unset in local dev.
SENTRY_DSN = os.environ.get("SENTRY_DSN")
if SENTRY_DSN:
    sentry_sdk.init(
        dsn=SENTRY_DSN,
        integrations=[DjangoIntegration()],
        traces_sample_rate=1.0 if DEBUG else 0.1,
        send_default_pii=False,
        environment="development" if DEBUG else "production",
    )

ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "").rstrip("/")
if not FRONTEND_URL:
    if DEBUG:
        FRONTEND_URL = "http://localhost:3000"
    else:
        raise ImproperlyConfigured(
            "FRONTEND_URL must be set in production so email links point to "
            "the public frontend, not localhost."
        )

frontend_url_parts = urlparse(FRONTEND_URL)
if frontend_url_parts.scheme not in {"http", "https"} or not frontend_url_parts.netloc:
    raise ImproperlyConfigured("FRONTEND_URL must be an absolute URL.")

if not DEBUG and frontend_url_parts.hostname in {"localhost", "127.0.0.1", "::1"}:
    raise ImproperlyConfigured(
        "FRONTEND_URL cannot point to localhost when DJANGO_DEBUG=false."
    )

# Public origin of this API itself — used to build absolute links (digest
# unsubscribe, open-tracking pixel) that email clients fetch directly,
# bypassing the Next.js server entirely.
BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8000").rstrip("/")


INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "storages",
    "accounts",
    "orgs",
    "billing",
    "analytics",
    "credibility",
    "social",
    "notifications",
    "messaging",
    "connections",
    "network",
    "advisory",
    "newsletter",
    "jobs",
    "affiliations",
    "investments",
    "cofounder",
    "nexus",
    "club",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Camada 1 (defesa em profundidade): injeta o viewer para RLS. No-op fora do Postgres.
    "orgs.middleware.RLSViewerMiddleware",
    # §7: respostas autenticadas nunca em cache partilhada.
    "orgs.middleware.PrivateCacheMiddleware",
]

ROOT_URLCONF = "beedero.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "beedero.wsgi.application"


# Database — always Postgres via DATABASE_URL, in every environment (also
# apply backend/docs/rls_postgres.sql). No SQLite fallback.
if not os.environ.get("DATABASE_URL"):
    raise ImproperlyConfigured(
        "DATABASE_URL must be set — the app always uses Postgres, there is no "
        "SQLite fallback."
    )

DATABASES = {"default": dj_database_url.parse(os.environ["DATABASE_URL"])}

# Shared across gunicorn workers. DatabaseCache needs no extra service, but
# every cache read is a round trip to the primary database and its `incr()` is
# a read-then-write rather than one atomic operation (see beedero/ratelimit.py)
# — so setting REDIS_URL switches the backend over with no code change.
REDIS_URL = os.environ.get("REDIS_URL", "").strip()

if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.db.DatabaseCache",
            "LOCATION": "django_cache",
        }
    }

# Link previews are fetched off the request thread (social/unfurl.py). Set to
# False to fetch inline — what the tests do, since a worker thread's writes
# would land outside the test's transaction.
UNFURL_IN_BACKGROUND = os.environ.get("UNFURL_IN_BACKGROUND", "1") != "0"

# How many reverse proxies sit in front of Django. The client's address is
# that many entries from the right of X-Forwarded-For — everything further
# left was put there by the caller and can claim anything at all, which is why
# reading the leftmost entry lets anyone pick their own identity for
# per-IP rate limits and visitor counts. Azure App Service puts exactly one
# front end in front of the container, hence the default. 0 means no proxy:
# ignore the header and believe REMOTE_ADDR only.
TRUSTED_PROXY_COUNT = int(os.environ.get("TRUSTED_PROXY_COUNT", "1"))

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "static"]

# Media (user uploads, e.g. profile pictures) — always Azure Blob Storage,
# in every environment. No local-disk fallback.
AZURE_ACCOUNT_NAME = os.environ.get("AZURE_ACCOUNT_NAME")
AZURE_ACCOUNT_KEY = os.environ.get("AZURE_ACCOUNT_KEY")
AZURE_CONTAINER = os.environ.get("AZURE_CONTAINER", "media")

if not (AZURE_ACCOUNT_NAME and AZURE_ACCOUNT_KEY):
    raise ImproperlyConfigured(
        "AZURE_ACCOUNT_NAME and AZURE_ACCOUNT_KEY must be set — media storage "
        "always uses Azure Blob Storage, there is no local-disk fallback."
    )

MEDIA_URL = f"https://{AZURE_ACCOUNT_NAME}.blob.core.windows.net/{AZURE_CONTAINER}/"

# Credibility-ladder documents (annual accounts, tax/SS clearance, ...) —
# a second, non-public container on the same storage account. Never served
# by MEDIA_URL/direct URL; only ever read through a short-lived SAS token
# minted by credibility.storage.private_doc_url. The container itself must
# be created in Azure with public access disabled before nivel 3 goes live.
AZURE_DOCS_PRIVATE_CONTAINER = os.environ.get("AZURE_DOCS_PRIVATE_CONTAINER", "docs-private")

STORAGES = {
    "default": {"BACKEND": "storages.backends.azure_storage.AzureStorage"},
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

# Transactional email (verification, password reset) — always Azure
# Communication Services, in every environment. No unconfigured SMTP
# fallback (that's what silently swallowed every verification email before).
AZURE_COMMUNICATION_CONNECTION_STRING = os.environ.get("AZURE_COMMUNICATION_CONNECTION_STRING")
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "")

if not (AZURE_COMMUNICATION_CONNECTION_STRING and DEFAULT_FROM_EMAIL):
    raise ImproperlyConfigured(
        "AZURE_COMMUNICATION_CONNECTION_STRING and DEFAULT_FROM_EMAIL must be "
        "set — transactional email always uses Azure Communication Services, "
        "there is no SMTP fallback."
    )

EMAIL_BACKEND = "beedero.email_backend.AzureCommunicationEmailBackend"

NEW_USER_NOTIFY_EMAIL = os.environ.get("NEW_USER_NOTIFY_EMAIL", "josevcandido@gmail.com")

# Signing secret for the Stripe webhook endpoint (`whsec_...`, from the Stripe
# dashboard). Tolerated unset at boot so local/CI runs need no Stripe account,
# but billing.views fails closed on it: with no secret, every delivery is
# rejected rather than trusted. Must be set before a paid plan goes live.
STRIPE_WEBHOOK_SECRET = os.environ.get("STRIPE_WEBHOOK_SECRET", "")

# One service account, two consumers (beedero/firebase.py): web push (FCM)
# and ID-token verification for authentication. Unset is tolerated at boot so
# local/CI runs don't need a real credential, but the two consumers diverge at
# runtime: push silently no-ops (progressive enhancement) while
# accounts.firebase_auth rejects every authenticated request.
FIREBASE_SERVICE_ACCOUNT_JSON = os.environ.get("FIREBASE_SERVICE_ACCOUNT_JSON", "")

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# App Service termina TLS na edge e reencaminha em HTTP; sem isto o Django
# nunca reconhece o pedido como seguro (afeta cookies seguros, CSRF).
SECURE_SSL_REDIRECT = not DEBUG
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_HSTS_SECONDS = 0 if DEBUG else 60 * 60 * 24 * 30
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SECURE_HSTS_PRELOAD = not DEBUG
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
X_FRAME_OPTIONS = "DENY"

def _origin_of(url: str) -> str:
    parts = urlparse(url)
    if parts.scheme in {"http", "https"} and parts.netloc:
        return f"{parts.scheme}://{parts.netloc}"
    return ""


# Django 4+ rejects HTTPS POSTs (including /admin/login/) whose Origin is not
# listed here. Always fold in BACKEND_URL / FRONTEND_URL and, in production,
# https://<each ALLOWED_HOST> so admin keeps working even when the env var is
# incomplete — Azure App Service is the usual place that gets forgotten.
_csrf_origins = {
    origin.strip()
    for origin in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",")
    if origin.strip()
}
for _url in (BACKEND_URL, FRONTEND_URL):
    _origin = _origin_of(_url)
    if _origin:
        _csrf_origins.add(_origin)
if not DEBUG:
    for _host in ALLOWED_HOSTS:
        _host = _host.strip()
        if _host and _host not in {"*", "localhost", "127.0.0.1", "[::1]"}:
            _csrf_origins.add(f"https://{_host}")
CSRF_TRUSTED_ORIGINS = sorted(_csrf_origins)

REST_FRAMEWORK = {
    # Firebase Authentication is the only authentication path. It replaced
    # Microsoft Entra External ID (CIAM), which in turn had replaced native
    # email/password auth.
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "accounts.firebase_auth.FirebaseIDTokenAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
}

CORS_ALLOWED_ORIGINS = os.environ.get(
    "CORS_ALLOWED_ORIGINS", "http://localhost:3000"
).split(",")
CORS_ALLOW_CREDENTIALS = True

# --- Billing: organisation subscriptions through Stripe (billing/gateway.py) --
# Prices include VAT; the amounts live in Stripe, the ids here.
STRIPE_SECRET_KEY = os.environ.get("STRIPE_SECRET_KEY", "")
# STRIPE_WEBHOOK_SECRET is read above, with the note on failing closed.
# Companies (€99/year, €9/month) — the names predate startups.
STRIPE_PRICE_YEARLY = os.environ.get("STRIPE_PRICE_YEARLY", "")
STRIPE_PRICE_MONTHLY = os.environ.get("STRIPE_PRICE_MONTHLY", "")
# Startups (€33/year, €3/month) — billing/plans.py.
STRIPE_PRICE_STARTUP_YEARLY = os.environ.get("STRIPE_PRICE_STARTUP_YEARLY", "")
STRIPE_PRICE_STARTUP_MONTHLY = os.environ.get("STRIPE_PRICE_STARTUP_MONTHLY", "")
# Optional: one customer-portal configuration per kind, so switching between
# monthly and yearly only offers that kind's prices (billing/subscriptions.py).
STRIPE_PORTAL_CONFIGURATION_STARTUP = os.environ.get("STRIPE_PORTAL_CONFIGURATION_STARTUP", "")
STRIPE_PORTAL_CONFIGURATION_COMPANY = os.environ.get("STRIPE_PORTAL_CONFIGURATION_COMPANY", "")
# Stripe Tax works out the VAT inside the price per customer; off until the
# accountant confirms the setup (see the subscriptions md).
STRIPE_AUTOMATIC_TAX = os.environ.get("STRIPE_AUTOMATIC_TAX", "false").lower() == "true"
# Without a key, development uses the offline stub. Production never does —
# the stub accepts unsigned webhooks, so it is tied to DEBUG and no
# environment variable can switch it on there. With no key and no stub,
# checkout answers "payments not configured".
BILLING_STRIPE_STUB = DEBUG and os.environ.get("BILLING_STRIPE_STUB", "true").lower() == "true"

# --- Image screening: Azure AI Content Safety (orgs/posting/moderation.py) ---
# Scores every feed photo for nudity, violence, hate and self-harm. Without
# an endpoint and key, screening is simply off and photos post as before —
# nothing fails closed here, because a dead screener must not close posting.
CONTENT_SAFETY_ENDPOINT = os.environ.get("CONTENT_SAFETY_ENDPOINT", "")
CONTENT_SAFETY_KEY = os.environ.get("CONTENT_SAFETY_KEY", "")
CONTENT_SAFETY_API_VERSION = os.environ.get("CONTENT_SAFETY_API_VERSION", "2024-09-01")
# Azure's severities come in steps of two: 0 none, 2 low, 4 medium, 6 high.
# Refuse at medium, ask a person at low. Both are env-tunable so the
# thresholds can be moved without a deploy if the queue is too noisy.
CONTENT_SAFETY_BLOCK_AT = int(os.environ.get("CONTENT_SAFETY_BLOCK_AT", "4"))
CONTENT_SAFETY_FLAG_AT = int(os.environ.get("CONTENT_SAFETY_FLAG_AT", "2"))
