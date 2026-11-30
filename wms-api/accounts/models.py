"""Custom user model with role-based access control and token versioning."""

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Warehouse user with explicit role and revocable token version."""

    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        AUDITOR = "AUDITOR", "Auditor"
        TECHNICIAN = "TECHNICIAN", "Technician"

    role = models.CharField(
        max_length=16,
        choices=Role.choices,
        default=Role.TECHNICIAN,
    )
    token_version = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["username"]

    def bump_token_version(self, save: bool = True) -> None:
        """Invalidate previously issued JWTs by incrementing token_version."""
        self.token_version += 1
        if save:
            self.save(update_fields=["token_version"])

    @property
    def is_admin_role(self) -> bool:
        return self.role == self.Role.ADMIN

    @property
    def is_auditor_role(self) -> bool:
        return self.role == self.Role.AUDITOR

    @property
    def is_technician_role(self) -> bool:
        return self.role == self.Role.TECHNICIAN
