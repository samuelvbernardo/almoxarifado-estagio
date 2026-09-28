from django.apps import AppConfig
from django.utils.translation import gettext_lazy as _


class MovementsConfig(AppConfig):
    name = "apps.movements"
    verbose_name = _("Movimentações")
