from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from .managers import ActiveManager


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

    def validate_unique(self, exclude=None):
        """O Django confere "já existe" pelo manager padrão, que esconde os inativos; aqui eles também contam,
        e texto não diferencia maiúsculas ("Limpeza" repete "limpeza").

        Vale para os formulários do admin. Na API, quem faz isso é o SoftDeleteModelSerializer.
        """
        super().validate_unique(exclude)
        errors = {}
        for field in self._meta.fields:
            if not field.unique or field.primary_key or field.name in (exclude or ()):
                continue
            value = getattr(self, field.attname)
            lookup = f"{field.attname}__iexact" if isinstance(field, models.CharField) else field.attname
            if value is not None and type(self).all_objects.filter(**{lookup: value}).exclude(pk=self.pk).exists():
                errors[field.name] = [self.unique_error_message(type(self), (field.name,))]
        if errors:
            raise ValidationError(errors)
