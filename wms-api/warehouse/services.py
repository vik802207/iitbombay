"""Transactional warehouse operations, grid initialization, and occupancy snapshot logic."""

from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException

from warehouse.models import (
    DailyOccupancySnapshot,
    Location,
    Pallet,
    Shuttle,
    WarehouseMovement,
)

COLUMNS = ("A", "B", "C", "D", "E")
ROWS = (1, 2, 3, 4, 5)
TRANSFER_POINT_CODE = "A1"
TOTAL_STORAGE_SLOTS = 24
DEFAULT_SHUTTLE_ID = "SH-01"

# Deterministic synthetic history for the 6 days preceding today (occupied out of 24).
SYNTHETIC_PRIOR_OCCUPANCY = (10, 12, 11, 14, 15, 13)

HISTORY_DEFINITION = (
    "Past 6 calendar days represent reproducible end-of-day occupied/free counts out of 24 "
    "storage locations (excluding transfer point A1). Today's entry reflects live current "
    "warehouse occupancy and updates immediately after every Load or Unload operation."
)


class ConflictError(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Warehouse state conflict."
    default_code = "conflict"


class ValidationBusinessError(APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Invalid warehouse operation."
    default_code = "invalid_operation"


def ensure_grid_and_shuttle() -> Shuttle:
    """Create all 25 grid locations (A1..E5) and the default shuttle if missing."""
    existing_codes = set(Location.objects.values_list("code", flat=True))
    to_create = []
    for row in ROWS:
        for col in COLUMNS:
            code = f"{col}{row}"
            if code not in existing_codes:
                kind = (
                    Location.Kind.TRANSFER
                    if code == TRANSFER_POINT_CODE
                    else Location.Kind.STORAGE
                )
                to_create.append(
                    Location(code=code, column=col, row=row, kind=kind)
                )
    if to_create:
        Location.objects.bulk_create(to_create, ignore_conflicts=True)

    shuttle, _ = Shuttle.objects.get_or_create(
        identifier=DEFAULT_SHUTTLE_ID,
        defaults={
            "status": Shuttle.Status.ONLINE,
            "battery_percent": 88,
            "last_location_code": TRANSFER_POINT_CODE,
        },
    )
    return shuttle


def get_live_occupancy_counts() -> tuple[int, int]:
    """Return (occupied_count, free_count) across the 24 storage slots."""
    occupied = Pallet.objects.filter(
        status=Pallet.Status.STORED,
        location__kind=Location.Kind.STORAGE,
    ).count()
    occupied = min(occupied, TOTAL_STORAGE_SLOTS)
    return occupied, TOTAL_STORAGE_SLOTS - occupied


def sync_today_snapshot() -> DailyOccupancySnapshot:
    """Upsert today's occupancy snapshot from live warehouse stock."""
    today = timezone.localdate()
    occupied, free = get_live_occupancy_counts()
    snapshot, _ = DailyOccupancySnapshot.objects.update_or_create(
        date=today,
        defaults={
            "occupied_count": occupied,
            "free_count": free,
            "is_synthetic": False,
        },
    )
    return snapshot


def get_seven_day_history() -> list[DailyOccupancySnapshot]:
    """Return ordered 7-day occupancy snapshots ending today, keeping today live."""
    today = timezone.localdate()
    sync_today_snapshot()
    start_date = today - timedelta(days=6)

    existing = {
        snap.date: snap
        for snap in DailyOccupancySnapshot.objects.filter(
            date__gte=start_date,
            date__lte=today,
        )
    }

    series: list[DailyOccupancySnapshot] = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        snap = existing.get(day)
        if snap is None:
            # Fill any missing historical day deterministically if calendar rolled over.
            idx = 5 - (offset - 1) if offset > 0 else 0
            occ = SYNTHETIC_PRIOR_OCCUPANCY[max(0, min(idx, len(SYNTHETIC_PRIOR_OCCUPANCY) - 1))]
            snap = DailyOccupancySnapshot.objects.create(
                date=day,
                occupied_count=occ,
                free_count=TOTAL_STORAGE_SLOTS - occ,
                is_synthetic=True,
            )
        series.append(snap)
    return series


@transaction.atomic
def load_pallet_to_location(
    *,
    user,
    pallet_number: str,
    barcode: str,
    item_name: str,
    quantity: int,
    destination_code: str,
) -> tuple[Pallet, WarehouseMovement, Shuttle]:
    """Palletize at A1 and transfer immediately into the target storage location."""
    shuttle = ensure_grid_and_shuttle()
    code = destination_code.strip().upper()
    clean_pallet_number = pallet_number.strip()
    clean_barcode = barcode.strip()
    clean_item = item_name.strip()

    if code == TRANSFER_POINT_CODE:
        raise ValidationBusinessError(
            "A1 is the transient transfer point and cannot hold stored pallets."
        )

    try:
        location = Location.objects.select_for_update().get(code=code)
    except Location.DoesNotExist as exc:
        raise ValidationBusinessError(f"Location '{code}' does not exist.") from exc

    if location.kind != Location.Kind.STORAGE:
        raise ValidationBusinessError(f"Location '{code}' is not a storage location.")

    if Pallet.objects.filter(location=location, status=Pallet.Status.STORED).exists():
        raise ConflictError(f"Storage location {code} is already occupied.")

    if Pallet.objects.filter(
        pallet_number__iexact=clean_pallet_number,
        status=Pallet.Status.STORED,
    ).exists():
        raise ConflictError(
            f"Pallet '{clean_pallet_number}' is already stored in the warehouse."
        )

    try:
        pallet = Pallet.objects.create(
            pallet_number=clean_pallet_number,
            barcode=clean_barcode,
            item_name=clean_item,
            quantity=quantity,
            location=location,
            status=Pallet.Status.STORED,
            loaded_by=user,
        )
    except IntegrityError as exc:
        raise ConflictError(
            f"Could not store pallet at {code}; the slot or pallet number is already in use."
        ) from exc

    shuttle.last_location_code = location.code
    shuttle.save(update_fields=["last_location_code", "updated_at"])

    movement = WarehouseMovement.objects.create(
        action=WarehouseMovement.Action.LOAD,
        pallet=pallet,
        pallet_number=pallet.pallet_number,
        barcode=pallet.barcode,
        item_name=pallet.item_name,
        quantity=pallet.quantity,
        from_location_code=TRANSFER_POINT_CODE,
        to_location_code=location.code,
        shuttle_identifier=shuttle.identifier,
        performed_by=user,
    )

    sync_today_snapshot()
    return pallet, movement, shuttle


@transaction.atomic
def unload_pallet_from_location(
    *,
    user,
    location_code: str,
) -> tuple[Pallet, WarehouseMovement, Shuttle, str]:
    """Return the location's pallet to A1 and remove it from warehouse stock."""
    shuttle = ensure_grid_and_shuttle()
    code = location_code.strip().upper()

    if code == TRANSFER_POINT_CODE:
        raise ValidationBusinessError(
            "A1 is the transient transfer point and has no stored pallet to unload."
        )

    try:
        location = Location.objects.select_for_update().get(code=code)
    except Location.DoesNotExist as exc:
        raise ValidationBusinessError(f"Location '{code}' does not exist.") from exc

    pallet = (
        Pallet.objects.select_for_update()
        .filter(location=location, status=Pallet.Status.STORED)
        .first()
    )
    if pallet is None:
        raise ConflictError(f"Storage location {code} is already free.")

    pallet.status = Pallet.Status.UNLOADED
    pallet.location = None
    pallet.unloaded_at = timezone.now()
    pallet.unloaded_by = user
    pallet.save(
        update_fields=["status", "location", "unloaded_at", "unloaded_by"]
    )

    shuttle.last_location_code = TRANSFER_POINT_CODE
    shuttle.save(update_fields=["last_location_code", "updated_at"])

    movement = WarehouseMovement.objects.create(
        action=WarehouseMovement.Action.UNLOAD,
        pallet=pallet,
        pallet_number=pallet.pallet_number,
        barcode=pallet.barcode,
        item_name=pallet.item_name,
        quantity=pallet.quantity,
        from_location_code=location.code,
        to_location_code=TRANSFER_POINT_CODE,
        shuttle_identifier=shuttle.identifier,
        performed_by=user,
    )

    sync_today_snapshot()
    return pallet, movement, shuttle, location.code
