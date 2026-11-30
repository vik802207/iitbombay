"""URL routing for warehouse operations, shuttle status, and auditor dashboard."""

from django.urls import path

from warehouse.views import (
    AuditorDashboardView,
    LoadPalletView,
    ShuttleStatusView,
    UnloadPalletView,
    WarehouseMapView,
)

urlpatterns = [
    path("warehouse/map/", WarehouseMapView.as_view(), name="warehouse-map"),
    path("warehouse/load/", LoadPalletView.as_view(), name="warehouse-load"),
    path("warehouse/unload/", UnloadPalletView.as_view(), name="warehouse-unload"),
    path("shuttle/", ShuttleStatusView.as_view(), name="shuttle-status"),
    path("auditor/dashboard/", AuditorDashboardView.as_view(), name="auditor-dashboard"),
]
