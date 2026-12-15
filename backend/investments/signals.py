"""Keep an investment on the books when the investor's account is deleted.

The row has to name either a user or an outside investor, never neither.
`on_delete=SET_NULL` only clears the user, which leaves the name blank and
the check constraint rejects the delete — the Nexus then says the database
refused to remove a related record.
"""

from django.core.exceptions import ObjectDoesNotExist
from django.db.models.signals import pre_delete
from django.dispatch import receiver

from accounts.models import User

from .models import InvestmentRecord


@receiver(pre_delete, sender=User)
def keep_the_investment_when_the_account_goes(sender, instance, **kwargs):
    try:
        profile = instance.investorprofile
    except ObjectDoesNotExist:
        profile = None
    name = ((profile.full_name if profile else "") or "").strip() or instance.email or f"Deleted user {instance.pk}"
    # Both columns in one UPDATE. Setting the name first, while the user is
    # still there, is itself a check-constraint violation.
    InvestmentRecord.objects.filter(investor_user=instance).update(
        investor_user=None,
        investor_external_name=name[:200],
    )
