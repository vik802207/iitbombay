"""Tests for warehouse grid, load/unload workflows, shuttle, auditor dashboard, and seeding."""

import os
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from warehouse.models import Location, Pallet, WarehouseMovement

User = get_user_model()


class WarehouseWorkflowTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            username="admin_w",
            password="StrongPassword123!",
            role=User.Role.ADMIN,
            is_staff=True,
        )
        self.auditor = User.objects.create_user(
            username="auditor_w",
            password="StrongPassword123!",
            role=User.Role.AUDITOR,
        )
        self.tech = User.objects.create_user(
            username="tech_w",
            password="StrongPassword123!",
            role=User.Role.TECHNICIAN,
        )

    def _auth(self, username: str, password: str = "StrongPassword123!"):
        res = self.client.post(
            reverse("auth-login"),
            {"username": username, "password": password},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")

    def test_health_endpoint_is_unauthenticated(self):
        res = self.client.get(reverse("health"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data, {"status": "ok"})

    def test_load_and_unload_workflow_and_constraints(self):
        self._auth("tech_w")

        # Initial map has 25 cells (A1 transfer + 24 storage)
        map_res = self.client.get(reverse("warehouse-map"))
        self.assertEqual(map_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(map_res.data["grid"]), 25)
        self.assertEqual(map_res.data["summary"]["free"], 24)

        # Reject loading into A1
        a1_res = self.client.post(
            reverse("warehouse-load"),
            {
                "pallet_number": "PLT-500",
                "barcode": "BC-500",
                "item_name": "Motor Unit",
                "quantity": 5,
                "destination_location": "A1",
            },
            format="json",
        )
        self.assertEqual(a1_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Load into B2
        load_res = self.client.post(
            reverse("warehouse-load"),
            {
                "pallet_number": "PLT-500",
                "barcode": "BC-500",
                "item_name": "Motor Unit",
                "quantity": 5,
                "destination_location": "B2",
            },
            format="json",
        )
        self.assertEqual(load_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(load_res.data["summary"]["occupied"], 1)

        # Reject loading another pallet into occupied B2
        dup_slot_res = self.client.post(
            reverse("warehouse-load"),
            {
                "pallet_number": "PLT-501",
                "barcode": "BC-501",
                "item_name": "Motor Unit",
                "quantity": 3,
                "destination_location": "B2",
            },
            format="json",
        )
        self.assertEqual(dup_slot_res.status_code, status.HTTP_409_CONFLICT)

        # Reject duplicate active pallet number into C3
        dup_pallet_res = self.client.post(
            reverse("warehouse-load"),
            {
                "pallet_number": "PLT-500",
                "barcode": "BC-500",
                "item_name": "Motor Unit",
                "quantity": 3,
                "destination_location": "C3",
            },
            format="json",
        )
        self.assertEqual(dup_pallet_res.status_code, status.HTTP_409_CONFLICT)

        # Unload B2
        unload_res = self.client.post(
            reverse("warehouse-unload"),
            {"location_code": "B2"},
            format="json",
        )
        self.assertEqual(unload_res.status_code, status.HTTP_200_OK)
        self.assertEqual(unload_res.data["summary"]["occupied"], 0)
        self.assertEqual(unload_res.data["summary"]["free"], 24)

        # Unloading empty B2 again returns 409
        empty_unload = self.client.post(
            reverse("warehouse-unload"),
            {"location_code": "B2"},
            format="json",
        )
        self.assertEqual(empty_unload.status_code, status.HTTP_409_CONFLICT)

    def test_role_isolation_for_auditor_and_technician(self):
        # Auditor cannot load or unload, but can access auditor dashboard & shuttle
        self._auth("auditor_w")
        self.assertEqual(
            self.client.post(
                reverse("warehouse-load"),
                {
                    "pallet_number": "PLT-X",
                    "barcode": "BC-X",
                    "item_name": "Box",
                    "quantity": 1,
                    "destination_location": "B1",
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                reverse("warehouse-unload"),
                {"location_code": "B1"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        dash_res = self.client.get(reverse("auditor-dashboard"))
        self.assertEqual(dash_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(dash_res.data["history_7d"]), 7)
        self.assertEqual(
            self.client.get(reverse("shuttle-status")).status_code,
            status.HTTP_200_OK,
        )

        # Technician cannot access auditor dashboard
        self._auth("tech_w")
        self.assertEqual(
            self.client.get(reverse("auditor-dashboard")).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(reverse("shuttle-status")).status_code,
            status.HTTP_200_OK,
        )

    def test_seed_demo_is_idempotent_and_preserves_live_changes(self):
        env = {
            "EVAL_ADMIN_USERNAME": "eval_admin",
            "EVAL_ADMIN_PASSWORD": "EvalAdminPass123!",
            "EVAL_AUDITOR_USERNAME": "eval_auditor",
            "EVAL_AUDITOR_PASSWORD": "EvalAuditorPass123!",
            "EVAL_TECHNICIAN_USERNAME": "eval_tech",
            "EVAL_TECHNICIAN_PASSWORD": "EvalTechPass123!",
        }
        with patch.dict(os.environ, env, clear=False):
            call_command("seed_demo")
            initial_pallets = Pallet.objects.filter(status=Pallet.Status.STORED).count()
            self.assertEqual(initial_pallets, 6)
            self.assertEqual(Location.objects.count(), 25)

            # Create a custom non-demo user and load one extra pallet
            User.objects.create_user(
                username="custom_non_demo",
                password="CustomPass123!",
                role=User.Role.TECHNICIAN,
            )
            self._auth("eval_tech", "EvalTechPass123!")
            load_res = self.client.post(
                reverse("warehouse-load"),
                {
                    "pallet_number": "PLT-EXTRA",
                    "barcode": "BC-EXTRA",
                    "item_name": "Extra Crate",
                    "quantity": 2,
                    "destination_location": "E5",
                },
                format="json",
            )
            self.assertEqual(load_res.status_code, status.HTTP_201_CREATED)

            # Re-run seed_demo -> must not duplicate users, must preserve non-demo user & E5 pallet
            call_command("seed_demo")
            self.assertTrue(User.objects.filter(username="custom_non_demo").exists())
            self.assertEqual(Pallet.objects.filter(status=Pallet.Status.STORED).count(), 7)
            self.assertEqual(
                WarehouseMovement.objects.filter(pallet_number="PLT-EXTRA").count(), 1
            )
