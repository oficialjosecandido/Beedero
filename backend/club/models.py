from django.db import models


class ClubApplication(models.Model):
    """One application to Olisipo, the Lisbon Beedero business club.

    Email is the identity: a second submit from the same address updates the
    row rather than creating a duplicate, so a corrected LinkedIn or company
    name does not leave two applications for the host to reconcile.
    """

    email = models.EmailField(unique=True)
    full_name = models.CharField(max_length=150)
    company = models.CharField(max_length=150)
    linkedin_url = models.URLField(max_length=300, blank=True, default="")
    note = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.full_name} <{self.email}>"
