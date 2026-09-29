from django.db import models
from django.utils.translation import gettext_lazy as _


class AccessResult(models.TextChoices):
    SUCCESS = "SUCCESS", _("Sucesso")
    FAILURE = "FAILURE", _("E-mail ou senha incorretos")
    LOCKED = "LOCKED", _("Bloqueado")
