from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.managers import ActiveManager
from apps.core.models import SoftDeleteModel


class Profile(models.TextChoices):
    ADMIN = "ADMIN", _("Administrador")
    STOREKEEPER = "STOREKEEPER", _("Almoxarife")


class UserManager(ActiveManager, BaseUserManager):
    """Como todo cadastro, esconde os inativos (que também não conseguem entrar)."""

    def create_user(self, email, password=None, **fields):
        user = self.model(email=email, **fields)
        user.set_password(password)
        user.save()
        return user

    def create_superuser(self, email, password=None, **fields):
        """Usado pelo `manage.py createsuperuser`: cria um usuário com perfil Administrador."""
        return self.create_user(email, password, profile=Profile.ADMIN, **fields)


class User(AbstractBaseUser, SoftDeleteModel):
    email = models.EmailField(_("E-mail"), unique=True)
    name = models.CharField(_("Nome"), max_length=150)
    profile = models.CharField(_("Perfil"), max_length=20, choices=Profile.choices)

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        verbose_name = _("Usuário")
        verbose_name_plural = _("Usuários")
        ordering = ["name"]

    def save(self, *args, **kwargs):
        self.email = self.email.lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name
