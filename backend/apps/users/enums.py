from django.db import models
from django.utils.translation import gettext_lazy as _


class Profile(models.TextChoices):
    ADMIN = "ADMIN", _("Administrador")
    STOREKEEPER = "STOREKEEPER", _("Almoxarife")
