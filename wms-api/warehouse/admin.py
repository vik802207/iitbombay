from django.contrib import admin

from warehouse.models import (
    DailyOccupancySnapshot,
    Location,
    Pallet,
    Shuttle,
    WarehouseMovement,
)

admin.site.register(Location)
admin.site.register(Shuttle)
admin.site.register(Pallet)
admin.site.register(WarehouseMovement)
admin.site.register(DailyOccupancySnapshot)
