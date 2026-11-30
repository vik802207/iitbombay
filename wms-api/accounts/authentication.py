"""JWT authentication that enforces active status and token_version."""

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed


class VersionedJWTAuthentication(JWTAuthentication):
    """Reject tokens belonging to deactivated users or stale token versions."""

    def get_user(self, validated_token):
        user = super().get_user(validated_token)
        if not user.is_active:
            raise AuthenticationFailed("User account is disabled.", code="user_inactive")

        token_version = validated_token.get("token_version")
        if token_version != user.token_version:
            raise AuthenticationFailed(
                "Session has been invalidated. Please sign in again.",
                code="token_revoked",
            )
        return user
