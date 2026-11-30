"""DRF permission classes mapping warehouse roles to API capabilities."""

from rest_framework.permissions import BasePermission

from accounts.models import User


class IsAdminRole(BasePermission):
    message = "Administrator privileges are required for this action."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.ADMIN
        )


class IsAuditorOrAdmin(BasePermission):
    message = "Auditor or Administrator privileges are required for this view."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in (User.Role.AUDITOR, User.Role.ADMIN)
        )


class IsTechnicianOrAdmin(BasePermission):
    message = "Technician or Administrator privileges are required for stock operations."

    def has_permission(self, request, view) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role in (User.Role.TECHNICIAN, User.Role.ADMIN)
        )
