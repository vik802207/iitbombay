"""Serializers for warehouse grid, pallets, shuttle, movements, and auditor history."""

from rest_framework import serializers

from warehouse.models import (
    DailyOccupancySnapshot,
    Location,
    Pallet,
    Shuttle,
    WarehouseMovement,
)


class PalletSerializer(serializers.ModelSerializer):
    location_code = serializers.SerializerMethodField()
    loaded_by_username = serializers.SerializerMethodField()

    class Meta:
        model = Pallet
        fields = [
            "id",
            "pallet_number",
            "barcode",
            "item_name",
            "quantity",
            "status",
            "location_code",
            "loaded_at",
            "loaded_by_username",
        ]

    def get_location_code(self, obj: Pallet) -> str | None:
        return obj.location.code if obj.location else None

    def get_loaded_by_username(self, obj: Pallet) -> str | None:
        return obj.loaded_by.username if obj.loaded_by else None


class LocationMapSerializer(serializers.ModelSerializer):
    occupied = serializers.SerializerMethodField()
    pallet = serializers.SerializerMethodField()

    class Meta:
        model = Location
        fields = ["code", "column", "row", "kind", "occupied", "pallet"]

    def get_occupied(self, obj: Location) -> bool:
        if obj.kind == Location.Kind.TRANSFER:
            return False
        pallet = getattr(obj, "current_pallet", None)
        return pallet is not None and pallet.status == Pallet.Status.STORED

    def get_pallet(self, obj: Location):
        if obj.kind == Location.Kind.TRANSFER:
            return None
        pallet = getattr(obj, "current_pallet", None)
        if pallet is not None and pallet.status == Pallet.Status.STORED:
            return PalletSerializer(pallet).data
        return None


class ShuttleSerializer(serializers.ModelSerializer):
    total_movements = serializers.SerializerMethodField()

    class Meta:
        model = Shuttle
        fields = [
            "identifier",
            "status",
            "battery_percent",
            "last_location_code",
            "updated_at",
            "total_movements",
        ]

    def get_total_movements(self, obj: Shuttle) -> int:
        return WarehouseMovement.objects.filter(shuttle_identifier=obj.identifier).count()


class WarehouseMovementSerializer(serializers.ModelSerializer):
    performed_by_username = serializers.SerializerMethodField()

    class Meta:
        model = WarehouseMovement
        fields = [
            "id",
            "action",
            "pallet_number",
            "barcode",
            "item_name",
            "quantity",
            "from_location_code",
            "to_location_code",
            "shuttle_identifier",
            "performed_by_username",
            "created_at",
        ]

    def get_performed_by_username(self, obj: WarehouseMovement) -> str | None:
        return obj.performed_by.username if obj.performed_by else None


class DailyOccupancySnapshotSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyOccupancySnapshot
        fields = ["date", "occupied_count", "free_count", "is_synthetic", "updated_at"]


class LoadPalletInputSerializer(serializers.Serializer):
    pallet_number = serializers.CharField(max_length=64, trim_whitespace=True)
    barcode = serializers.CharField(max_length=64, trim_whitespace=True)
    item_name = serializers.CharField(max_length=128, trim_whitespace=True)
    quantity = serializers.IntegerField(min_value=1, max_value=1_000_000)
    destination_location = serializers.CharField(max_length=2, trim_whitespace=True)

    def validate_pallet_number(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Pallet number is required.")
        return value

    def validate_barcode(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Barcode is required.")
        return value

    def validate_item_name(self, value: str) -> str:
        if not value:
            raise serializers.ValidationError("Item/product name is required.")
        return value

    def validate_destination_location(self, value: str) -> str:
        code = value.upper()
        if len(code) != 2 or code[0] not in "ABCDE" or code[1] not in "12345":
            raise serializers.ValidationError(
                "Destination must be a valid floor coordinate (A1 through E5)."
            )
        return code


class UnloadPalletInputSerializer(serializers.Serializer):
    location_code = serializers.CharField(max_length=2, trim_whitespace=True)

    def validate_location_code(self, value: str) -> str:
        code = value.upper()
        if len(code) != 2 or code[0] not in "ABCDE" or code[1] not in "12345":
            raise serializers.ValidationError(
                "Location must be a valid floor coordinate (A1 through E5)."
            )
        return code
