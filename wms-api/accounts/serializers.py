"""Serializers for authentication and administrator user management."""

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.tokens import RefreshToken

User = get_user_model()


class UserSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "role", "is_active", "date_joined", "last_login"]
        read_only_fields = fields


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Include user role and token_version in JWT claims and login payload."""

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["role"] = user.role
        token["token_version"] = user.token_version
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSummarySerializer(self.user).data
        return data


class CustomTokenRefreshSerializer(TokenRefreshSerializer):
    """Verify user is still active and token_version matches before refreshing."""

    def validate(self, attrs):
        refresh = RefreshToken(attrs["refresh"])
        user_id = refresh.get("user_id")
        try:
            user = User.objects.get(pk=user_id)
        except User.DoesNotExist as exc:
            raise AuthenticationFailed("User no longer exists.") from exc

        if not user.is_active:
            raise AuthenticationFailed("User account is disabled.")
        if refresh.get("token_version") != user.token_version:
            raise AuthenticationFailed("Refresh token has been revoked.")

        data = super().validate(attrs)
        data["user"] = UserSummarySerializer(user).data
        return data


class UserCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=User.Role.choices)

    class Meta:
        model = User
        fields = ["id", "username", "password", "role", "is_active"]
        read_only_fields = ["id"]

    def validate_username(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Username cannot be blank.")
        if User.objects.filter(username__iexact=cleaned).exists():
            raise serializers.ValidationError("A user with this username already exists.")
        return cleaned

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        role = validated_data.get("role", User.Role.TECHNICIAN)
        is_active = validated_data.get("is_active", True)
        user = User(
            username=validated_data["username"],
            role=role,
            is_active=is_active,
            is_staff=(role == User.Role.ADMIN),
        )
        user.set_password(password)
        user.save()
        return user


class UserUpdateSerializer(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=User.Role.choices, required=False)
    is_active = serializers.BooleanField(required=False)

    class Meta:
        model = User
        fields = ["role", "is_active"]

    def validate(self, attrs):
        request_user = self.context["request"].user
        target_user = self.instance
        next_role = attrs.get("role", target_user.role)
        next_active = attrs.get("is_active", target_user.is_active)

        if target_user.pk == request_user.pk:
            if not next_active:
                raise serializers.ValidationError(
                    {"is_active": "You cannot deactivate your own active administrator account."}
                )
            if next_role != User.Role.ADMIN:
                raise serializers.ValidationError(
                    {"role": "You cannot demote your own administrator account."}
                )

        was_active_admin = target_user.is_active and target_user.role == User.Role.ADMIN
        will_be_active_admin = next_active and next_role == User.Role.ADMIN
        if was_active_admin and not will_be_active_admin:
            other_active_admins = (
                User.objects.filter(role=User.Role.ADMIN, is_active=True)
                .exclude(pk=target_user.pk)
                .count()
            )
            if other_active_admins == 0:
                raise serializers.ValidationError(
                    "At least one active administrator account must remain."
                )

        return attrs

    def update(self, instance, validated_data):
        role_changed = "role" in validated_data and validated_data["role"] != instance.role
        deactivated = (
            "is_active" in validated_data
            and instance.is_active
            and not validated_data["is_active"]
        )
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.is_staff = instance.role == User.Role.ADMIN
        if role_changed or deactivated:
            instance.token_version += 1
        instance.save()
        return instance


class ResetPasswordSerializer(serializers.Serializer):
    password = serializers.CharField(write_only=True, min_length=8)

    def validate_password(self, value: str) -> str:
        validate_password(value, user=self.context.get("target_user"))
        return value
