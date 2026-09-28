from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _


class BaseModel(models.Model):
    """Todo modelo herda daqui: guarda quem criou, quem alterou por último e quando (RN05)."""

    created_at = models.DateTimeField(_("Criado em"), auto_now_add=True)
    updated_at = models.DateTimeField(_("Alterado em"), auto_now=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name=_("Criado por"),
        null=True,
        editable=False,
        on_delete=models.PROTECT,
        related_name="+",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name=_("Alterado por"),
        null=True,
        editable=False,
        on_delete=models.PROTECT,
        related_name="+",
    )

    class Meta:
        abstract = True


class ActiveManager(models.Manager):
    """Manager padrão dos cadastros: devolve só os ativos."""

    def get_queryset(self):
        return super().get_queryset().filter(is_active=True)


class SoftDeleteModel(BaseModel):
    """Para cadastros: nunca são excluídos, só inativados e reativados (RN05).

    `Model.objects` esconde os inativos automaticamente; `Model.all_objects` enxerga todos
    (listar inativos, reativar). Chaves estrangeiras (ex.: movimentação → material) continuam
    enxergando o inativo, então o histórico não quebra.
    """

    is_active = models.BooleanField(_("Ativo"), default=True)

    objects = ActiveManager()
    all_objects = models.Manager()

    class Meta:
        abstract = True
