"""Tests for authentication, role permissions, and administrator user management."""

from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

User = get_user_model()


class AccountsRBACTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_u",
            password="StrongPassword123!",
            role=User.Role.ADMIN,
            is_staff=True,
        )
        self.auditor = User.objects.create_user(
            username="auditor_u",
            password="StrongPassword123!",
            role=User.Role.AUDITOR,
        )
        self.tech = User.objects.create_user(
            username="tech_u",
            password="StrongPassword123!",
            role=User.Role.TECHNICIAN,
        )

    def _login(self, username: str, password: str) -> str:
        res = self.client.post(
            reverse("auth-login"),
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        return res.data["access"]

    def test_admin_can_create_reset_password_and_deactivate_user(self):
        admin_token = self._login("admin_u", "StrongPassword123!")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")

        # Create technician
        create_res = self.client.post(
            reverse("user-list"),
            {
                "username": "new_tech",
                "password": "InitialPass999!",
                "role": "TECHNICIAN",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        user_id = create_res.data["id"]

        # New user logs in
        new_token = self._login("new_tech", "InitialPass999!")

        # Admin resets password -> old token must immediately be rejected
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        reset_res = self.client.post(
            reverse("user-reset-password", args=[user_id]),
            {"password": "UpdatedPass999!"},
            format="json",
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {new_token}")
        me_res = self.client.get(reverse("auth-me"))
        self.assertEqual(me_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Login with new password succeeds
        fresh_token = self._login("new_tech", "UpdatedPass999!")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fresh_token}")
        self.assertEqual(self.client.get(reverse("auth-me")).status_code, status.HTTP_200_OK)

        # Admin deactivates user -> fresh token rejected
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {admin_token}")
        patch_res = self.client.patch(
            reverse("user-detail", args=[user_id]),
            {"is_active": False},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {fresh_token}")
        self.assertEqual(
            self.client.get(reverse("auth-me")).status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

    def test_non_admin_cannot_access_user_management(self):
        for uname in ("auditor_u", "tech_u"):
            token = self._login(uname, "StrongPassword123!")
            self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
            res = self.client.get(reverse("user-list"))
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
