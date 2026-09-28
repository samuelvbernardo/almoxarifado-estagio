from django.urls import include, path

urlpatterns = [
    path("", include("apps.users.api.v1.router")),
    path("", include("apps.sectors.api.v1.router")),
    path("", include("apps.materials.api.v1.router")),
    path("", include("apps.suppliers.api.v1.router")),
    path("", include("apps.stock.api.v1.router")),
    path("", include("apps.movements.api.v1.router")),
    path("", include("apps.requisitions.api.v1.router")),
]
