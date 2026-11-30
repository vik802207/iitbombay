"""Views for authentication and administrator user management."""

from django.contrib.auth import get_user_model
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from accounts.permissions import IsAdminRole
from accounts.serializers import (
    CustomTokenObtainPairSerializer,
    CustomTokenRefreshSerializer,
    ResetPasswordSerializer,
    UserCreateSerializer,
    UserSummarySerializer,
    UserUpdateSerializer,
)

User = get_user_model()


class LoginView(TokenObtainPairView):
    permission_classes = [AllowAny]
    serializer_class = CustomTokenObtainPairSerializer


class RefreshView(TokenRefreshView):
    permission_classes = [AllowAny]
    serializer_class = CustomTokenRefreshSerializer


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSummarySerializer(request.user).data)


class UserViewSet(viewsets.ModelViewSet):
    """Administrator-only CRUD and credential management for user accounts."""

    queryset = User.objects.all().order_by("username")
    permission_classes = [IsAdminRole]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return UserCreateSerializer
        if self.action in ("partial_update", "update"):
            return UserUpdateSerializer
        return UserSummarySerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            UserSummarySerializer(user).data,
            status=status.HTTP_201_CREATED,
        )

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSummarySerializer(user).data)

    def destroy(self, request, *args, **kwargs):
        target_user = self.get_object()
        if target_user.pk == request.user.pk:
            return Response(
                {"detail": "You cannot delete your own active administrator account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if target_user.role == User.Role.ADMIN and target_user.is_active:
            other_active_admins = (
                User.objects.filter(role=User.Role.ADMIN, is_active=True)
                .exclude(pk=target_user.pk)
                .count()
            )
            if other_active_admins == 0:
                return Response(
                    {"detail": "At least one active administrator account must remain."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        target_user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"], url_path="reset-password")
    def reset_password(self, request, pk=None):
        target_user = self.get_object()
        serializer = ResetPasswordSerializer(
            data=request.data,
            context={"target_user": target_user},
        )
        serializer.is_valid(raise_exception=True)
        target_user.set_password(serializer.validated_data["password"])
        target_user.token_version += 1
        target_user.save(update_fields=["password", "token_version"])
        return Response(
            {
                "detail": f"Password updated for {target_user.username}. Existing sessions were invalidated.",
                "user": UserSummarySerializer(target_user).data,
            }
        )
