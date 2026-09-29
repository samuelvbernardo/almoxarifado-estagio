from django.contrib.auth.base_user import AbstractBaseUser
from django.db import models
from django.utils.translation import gettext_lazy as _
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.core.models import SoftDeleteModel

from .enums import Profile
from .managers import UserManager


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

    # Só o Administrador entra no admin do Django, com acesso a tudo.
    @property
    def is_staff(self):
        return self.profile == Profile.ADMIN

    def has_perm(self, perm, obj=None):
        return self.is_active and self.is_staff

    def has_module_perms(self, app_label):
        return self.is_active and self.is_staff

    def save(self, *args, **kwargs):
        self.email = self.email.lower()
        # O set_password() guarda a senha nova em _password até o save. Quando o próprio Django
        # só atualiza o hash no login, ele limpa _password antes, e isso não conta como troca.
        password_changed = self._password is not None and self.pk is not None
        super().save(*args, **kwargs)
        if password_changed:
            # Senha nova derruba as sessões abertas na API, pela API ou pelo admin: os refresh vão para a blacklist.
            # O access de cada sessão continua valendo até expirar (15 min).
            open_tokens = OutstandingToken.objects.filter(user=self, blacklistedtoken__isnull=True)
            BlacklistedToken.objects.bulk_create([BlacklistedToken(token=token) for token in open_tokens])

    def __str__(self):
        return self.name
