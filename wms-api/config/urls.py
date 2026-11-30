"""Root URL configuration for the Warehouse Management System API."""

from django.contrib import admin
from django.urls import include, path

from warehouse.views import HealthView

urlpatterns = [
    path("", HealthView.as_view(), name="root-health"),
    path("health/", HealthView.as_view(), name="health"),
    path("admin/", admin.site.urls),
    path("api/", include("accounts.urls")),
    path("api/", include("warehouse.urls")),
]
