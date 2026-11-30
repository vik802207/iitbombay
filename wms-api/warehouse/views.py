"""Warehouse API views: health check, map, load/unload, shuttle, and auditor dashboard."""

from django.db import connection
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAuditorOrAdmin, IsTechnicianOrAdmin
from warehouse.models import Location, Pallet, WarehouseMovement
from warehouse.serializers import (
    DailyOccupancySnapshotSerializer,
    LoadPalletInputSerializer,
    LocationMapSerializer,
    PalletSerializer,
    ShuttleSerializer,
    UnloadPalletInputSerializer,
    WarehouseMovementSerializer,
)
from warehouse.services import (
    HISTORY_DEFINITION,
    TOTAL_STORAGE_SLOTS,
    TRANSFER_POINT_CODE,
    ensure_grid_and_shuttle,
    get_live_occupancy_counts,
    get_seven_day_history,
    load_pallet_to_location,
    unload_pallet_from_location,
)


class HealthView(APIView):
    """Unauthenticated readiness endpoint verifying API and database connectivity."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response({"status": "ok"})


class WarehouseMapView(APIView):
    """Return the full 5x5 warehouse floor, occupancy counts, and shuttle status."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        shuttle = ensure_grid_and_shuttle()
        locations = (
            Location.objects.select_related("current_pallet", "current_pallet__loaded_by")
            .order_by("row", "column")
        )
        occupied, free = get_live_occupancy_counts()
        return Response(
            {
                "grid": LocationMapSerializer(locations, many=True).data,
                "summary": {
                    "total_storage": TOTAL_STORAGE_SLOTS,
                    "occupied": occupied,
                    "free": free,
                    "transfer_point": TRANSFER_POINT_CODE,
                },
                "shuttle": ShuttleSerializer(shuttle).data,
                "server_time": timezone.now().isoformat(),
            }
        )


class LoadPalletView(APIView):
    """Load a pallet at A1 and transfer it immediately to a free storage location."""

    permission_classes = [IsTechnicianOrAdmin]

    def post(self, request):
        serializer = LoadPalletInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        pallet, movement, shuttle = load_pallet_to_location(
            user=request.user,
            pallet_number=data["pallet_number"],
            barcode=data["barcode"],
            item_name=data["item_name"],
            quantity=data["quantity"],
            destination_code=data["destination_location"],
        )
        occupied, free = get_live_occupancy_counts()
        return Response(
            {
                "message": (
                    f"Pallet {pallet.pallet_number} received at {TRANSFER_POINT_CODE} "
                    f"and transferred to {pallet.location.code} via shuttle {shuttle.identifier}."
                ),
                "pallet": PalletSerializer(pallet).data,
                "movement": WarehouseMovementSerializer(movement).data,
                "summary": {
                    "total_storage": TOTAL_STORAGE_SLOTS,
                    "occupied": occupied,
                    "free": free,
                    "transfer_point": TRANSFER_POINT_CODE,
                },
            },
            status=status.HTTP_201_CREATED,
        )


class UnloadPalletView(APIView):
    """Return an occupied location's pallet to A1 and remove it from stock."""

    permission_classes = [IsTechnicianOrAdmin]

    def post(self, request):
        serializer = UnloadPalletInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        pallet, movement, shuttle, source_code = unload_pallet_from_location(
            user=request.user,
            location_code=data["location_code"],
        )
        occupied, free = get_live_occupancy_counts()
        return Response(
            {
                "message": (
                    f"Pallet {pallet.pallet_number} returned from {source_code} to "
                    f"{TRANSFER_POINT_CODE} by shuttle {shuttle.identifier} and removed from stock."
                ),
                "unloaded_location": source_code,
                "pallet": PalletSerializer(pallet).data,
                "movement": WarehouseMovementSerializer(movement).data,
                "summary": {
                    "total_storage": TOTAL_STORAGE_SLOTS,
                    "occupied": occupied,
                    "free": free,
                    "transfer_point": TRANSFER_POINT_CODE,
                },
            },
            status=status.HTTP_200_OK,
        )


class ShuttleStatusView(APIView):
    """Return the database-backed status for the warehouse shuttle."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        shuttle = ensure_grid_and_shuttle()
        return Response(ShuttleSerializer(shuttle).data)


class AuditorDashboardView(APIView):
    """Auditor & Admin inspection dashboard: occupancy summary, 7-day chart, pallets, movements."""

    permission_classes = [IsAuditorOrAdmin]

    def get(self, request):
        ensure_grid_and_shuttle()
        occupied, free = get_live_occupancy_counts()
        history = get_seven_day_history()
        stored_pallets = (
            Pallet.objects.filter(status=Pallet.Status.STORED)
            .select_related("location", "loaded_by")
            .order_by("location__row", "location__column")
        )
        movements = (
            WarehouseMovement.objects.select_related("performed_by")
            .order_by("-created_at", "-id")[:50]
        )
        occupancy_rate = round((occupied / TOTAL_STORAGE_SLOTS) * 100, 1)

        return Response(
            {
                "summary": {
                    "total_storage": TOTAL_STORAGE_SLOTS,
                    "occupied": occupied,
                    "free": free,
                    "occupancy_rate_percent": occupancy_rate,
                },
                "history_definition": HISTORY_DEFINITION,
                "history_7d": DailyOccupancySnapshotSerializer(history, many=True).data,
                "pallets": PalletSerializer(stored_pallets, many=True).data,
                "recent_movements": WarehouseMovementSerializer(movements, many=True).data,
            }
        )
