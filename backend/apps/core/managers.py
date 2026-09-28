from django.db import models


class ActiveManager(models.Manager):
    """Manager padrão dos cadastros com soft delete: devolve só os ativos."""

    def get_queryset(self):
        return super().get_queryset().filter(is_active=True)
