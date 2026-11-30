"""Warehouse domain models: 5x5 grid locations, pallets, shuttle, movements, and history."""

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q


class Location(models.Model):
    """Represents one cell in the 5x5 warehouse floor (A1..E5)."""

    class Kind(models.TextChoices):
        TRANSFER = "TRANSFER", "Transfer Point"
        STORAGE = "STORAGE", "Storage Location"

    code = models.CharField(max_length=2, unique=True)
    column = models.CharField(max_length=1)
    row = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    kind = models.CharField(
        max_length=16,
        choices=Kind.choices,
        default=Kind.STORAGE,
    )

    class Meta:
        ordering = ["row", "column"]

    def __str__(self) -> str:
        return f"{self.code} ({self.kind})"


class Shuttle(models.Model):
    """Database-backed status for the warehouse transfer shuttle."""

    class Status(models.TextChoices):
        ONLINE = "ONLINE", "Online"
        IDLE = "IDLE", "Idle"
        BUSY = "BUSY", "Busy"
        MAINTENANCE = "MAINTENANCE", "Maintenance"

    identifier = models.CharField(max_length=32, unique=True)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.ONLINE,
    )
    battery_percent = models.PositiveSmallIntegerField(
        default=88,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    last_location_code = models.CharField(max_length=2, default="A1")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["identifier"]

    def __str__(self) -> str:
        return f"{self.identifier} ({self.status}, {self.battery_percent}%)"


class Pallet(models.Model):
    """Represents a pallet currently stored in a location or previously unloaded."""

    class Status(models.TextChoices):
        STORED = "STORED", "Stored"
        UNLOADED = "UNLOADED", "Unloaded"

    pallet_number = models.CharField(max_length=64)
    barcode = models.CharField(max_length=64)
    item_name = models.CharField(max_length=128)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    location = models.OneToOneField(
        Location,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="current_pallet",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.STORED,
    )
    loaded_at = models.DateTimeField(auto_now_add=True)
    loaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="loaded_pallets",
    )
    unloaded_at = models.DateTimeField(null=True, blank=True)
    unloaded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="unloaded_pallets",
    )

    class Meta:
        ordering = ["location__row", "location__column", "-loaded_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["pallet_number"],
                condition=Q(status="STORED"),
                name="unique_stored_pallet_number",
            )
        ]

    def __str__(self) -> str:
        slot = self.location.code if self.location else "UNLOADED"
        return f"{self.pallet_number} @ {slot}"


class WarehouseMovement(models.Model):
    """Immutable audit log of shuttle load and unload movements."""

    class Action(models.TextChoices):
        LOAD = "LOAD", "Load"
        UNLOAD = "UNLOAD", "Unload"

    action = models.CharField(max_length=16, choices=Action.choices)
    pallet = models.ForeignKey(
        Pallet,
        on_delete=models.CASCADE,
        related_name="movements",
    )
    pallet_number = models.CharField(max_length=64)
    barcode = models.CharField(max_length=64)
    item_name = models.CharField(max_length=128)
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    from_location_code = models.CharField(max_length=2)
    to_location_code = models.CharField(max_length=2)
    shuttle_identifier = models.CharField(max_length=32)
    performed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="warehouse_movements",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self) -> str:
        return f"{self.action}: {self.pallet_number} ({self.from_location_code} -> {self.to_location_code})"


class DailyOccupancySnapshot(models.Model):
    """Daily occupancy snapshot for the 7-day auditor chart."""

    date = models.DateField(unique=True)
    occupied_count = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(24)]
    )
    free_count = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(0), MaxValueValidator(24)]
    )
    is_synthetic = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["date"]

    def __str__(self) -> str:
        return f"{self.date}: {self.occupied_count}/24 occupied"
