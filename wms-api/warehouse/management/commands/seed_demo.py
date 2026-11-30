"""Idempotent setup command for demo accounts, 5x5 warehouse floor, shuttle, and 7-day history."""

import os
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from warehouse.models import (
    DailyOccupancySnapshot,
    Location,
    Pallet,
    WarehouseMovement,
)
from warehouse.services import (
    SYNTHETIC_PRIOR_OCCUPANCY,
    TOTAL_STORAGE_SLOTS,
    TRANSFER_POINT_CODE,
    ensure_grid_and_shuttle,
    sync_today_snapshot,
)

User = get_user_model()

DEMO_ACCOUNTS = (
    ("ADMIN", "EVAL_ADMIN_USERNAME", "EVAL_ADMIN_PASSWORD"),
    ("AUDITOR", "EVAL_AUDITOR_USERNAME", "EVAL_AUDITOR_PASSWORD"),
    ("TECHNICIAN", "EVAL_TECHNICIAN_USERNAME", "EVAL_TECHNICIAN_PASSWORD"),
)

INITIAL_PALLETS = (
    {
        "location_code": "B1",
        "pallet_number": "PLT-1001",
        "barcode": "BC-900101",
        "item_name": "Servo Drive Assembly",
        "quantity": 24,
    },
    {
        "location_code": "C2",
        "pallet_number": "PLT-1002",
        "barcode": "BC-900102",
        "item_name": "Optical Sensor Module",
        "quantity": 60,
    },
    {
        "location_code": "D2",
        "pallet_number": "PLT-1003",
        "barcode": "BC-900103",
        "item_name": "Linear Rail Kit 1200mm",
        "quantity": 12,
    },
    {
        "location_code": "A3",
        "pallet_number": "PLT-1004",
        "barcode": "BC-900104",
        "item_name": "24V Power Supply Unit",
        "quantity": 40,
    },
    {
        "location_code": "E4",
        "pallet_number": "PLT-1005",
        "barcode": "BC-900105",
        "item_name": "Safety Light Curtain",
        "quantity": 16,
    },
    {
        "location_code": "B5",
        "pallet_number": "PLT-1006",
        "barcode": "BC-900106",
        "item_name": "Industrial Barcode Scanner",
        "quantity": 30,
    },
)


class Command(BaseCommand):
    help = "Idempotently seed demo users (from EVAL_* env vars), 5x5 grid, shuttle, sample pallets, and 7-day history."

    @transaction.atomic
    def handle(self, *args, **options):
        credentials: list[tuple[str, str, str]] = []
        missing_vars: list[str] = []

        for role, user_var, pass_var in DEMO_ACCOUNTS:
            username = os.environ.get(user_var, "").strip()
            password = os.environ.get(pass_var, "").strip()
            if not username:
                missing_vars.append(user_var)
            if not password:
                missing_vars.append(pass_var)
            credentials.append((role, username, password))

        if missing_vars:
            raise CommandError(
                "Missing required environment variable(s) for seed_demo: "
                + ", ".join(missing_vars)
            )

        seeded_users: dict[str, User] = {}
        for role, username, password in credentials:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "role": role,
                    "is_active": True,
                    "is_staff": role == User.Role.ADMIN,
                },
            )
            user.role = role
            user.is_active = True
            user.is_staff = role == User.Role.ADMIN
            user.set_password(password)
            user.save()
            seeded_users[role] = user
            verb = "Created" if created else "Updated"
            self.stdout.write(f"{verb} demo {role.lower()} account: {username}")

        shuttle = ensure_grid_and_shuttle()
        self.stdout.write(
            f"Warehouse grid ready (25 locations) and shuttle {shuttle.identifier} initialized."
        )

        # Seed initial pallets only on an empty pallet ledger so repeated runs preserve live stock.
        if not Pallet.objects.exists() and not WarehouseMovement.objects.exists():
            tech_user = seeded_users["TECHNICIAN"]
            locations = {loc.code: loc for loc in Location.objects.all()}
            for item in INITIAL_PALLETS:
                loc = locations[item["location_code"]]
                pallet = Pallet.objects.create(
                    pallet_number=item["pallet_number"],
                    barcode=item["barcode"],
                    item_name=item["item_name"],
                    quantity=item["quantity"],
                    location=loc,
                    status=Pallet.Status.STORED,
                    loaded_by=tech_user,
                )
                WarehouseMovement.objects.create(
                    action=WarehouseMovement.Action.LOAD,
                    pallet=pallet,
                    pallet_number=pallet.pallet_number,
                    barcode=pallet.barcode,
                    item_name=pallet.item_name,
                    quantity=pallet.quantity,
                    from_location_code=TRANSFER_POINT_CODE,
                    to_location_code=loc.code,
                    shuttle_identifier=shuttle.identifier,
                    performed_by=tech_user,
                )
            self.stdout.write(f"Seeded {len(INITIAL_PALLETS)} initial sample pallets.")
        else:
            self.stdout.write("Existing pallet records found; preserving current stock.")

        today = timezone.localdate()
        for idx, occupied in enumerate(SYNTHETIC_PRIOR_OCCUPANCY):
            days_ago = len(SYNTHETIC_PRIOR_OCCUPANCY) - idx
            day = today - timedelta(days=days_ago)
            DailyOccupancySnapshot.objects.get_or_create(
                date=day,
                defaults={
                    "occupied_count": occupied,
                    "free_count": TOTAL_STORAGE_SLOTS - occupied,
                    "is_synthetic": True,
                },
            )
        sync_today_snapshot()
        self.stdout.write("7-day occupancy history synchronized.")
