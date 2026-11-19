from rest_framework import routers

from .viewsets import AuthViewSet, UserViewSet

router = routers.SimpleRouter()
router.register(r"auth", AuthViewSet, basename="auth")
router.register(r"users", UserViewSet, basename="user")

urlpatterns = router.urls