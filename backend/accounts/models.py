from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _

from core.models import SoftDeleteModel


class Sector(SoftDeleteModel):
    name = models.CharField(_("Nome"), max_length=150)

    class Meta:
        verbose_name = _("Setor")
        verbose_name_plural = _("Setores")
        ordering = ["name"]

    def __str__(self):
        return self.name


class Profile(models.TextChoices):
    ADMIN = "ADMIN", _("Administrador")
    STOREKEEPER = "STOREKEEPER", _("Almoxarife")
    MANAGER = "MANAGER", _("Gestor de setor")
    REQUESTER = "REQUESTER", _("Solicitante")


class UserManager(BaseUserManager):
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
    sector = models.ForeignKey(
        Sector,
        verbose_name=_("Setor"),
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="users",
    )

    objects = UserManager()

    USERNAME_FIELD = "email"
    EMAIL_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        verbose_name = _("Usuário")
        verbose_name_plural = _("Usuários")
        ordering = ["name"]
        constraints = [
            # Solicitante e gestor têm setor; almoxarife e administrador, não.
            models.CheckConstraint(
                condition=Q(profile__in=[Profile.MANAGER, Profile.REQUESTER], sector__isnull=False)
                | Q(profile__in=[Profile.ADMIN, Profile.STOREKEEPER], sector__isnull=True),
                name="user_sector_matches_profile",
            ),
        ]

    def save(self, *args, **kwargs):
        self.email = self.email.lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name
