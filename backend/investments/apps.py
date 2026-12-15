from django.apps import AppConfig


class InvestmentsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "investments"

    def ready(self):
        from . import signals  # noqa: F401 — registers the pre_delete handler
