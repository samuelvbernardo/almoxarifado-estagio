"""Registros do sistema (RF17). Só se criam e se consultam: nunca são editados nem apagados."""

from django.conf import settings
from django.contrib.admin.models import LogEntry
from django.db import models
from django.utils.translation import gettext_lazy as _

from .enums import AccessResult


class AccessLog(models.Model):
    """Registro de acessos (RN16). Não herda BaseModel: é um registro do sistema, não um cadastro."""

    created_at = models.DateTimeField(_("Data e hora"), auto_now_add=True)
    email = models.EmailField(_("E-mail"))
    result = models.CharField(_("Resultado"), max_length=20, choices=AccessResult.choices)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name=_("Usuário"),
        null=True,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        verbose_name = _("Registro de acesso")
        verbose_name_plural = _("Registros de acesso")
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.email} · {self.get_result_display()}"


class ActionLog(LogEntry):
    """Registro de ações (RN15): é o histórico do próprio admin do Django, que a API também alimenta."""

    class Meta:
        proxy = True
        verbose_name = _("Registro de ação")
        verbose_name_plural = _("Registros de ações")
