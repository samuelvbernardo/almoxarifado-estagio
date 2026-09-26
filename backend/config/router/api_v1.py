from django.urls import include, path

urlpatterns = [
    path("", include("accounts.api.v1.router")),
    path("", include("catalog.api.v1.router")),
]
