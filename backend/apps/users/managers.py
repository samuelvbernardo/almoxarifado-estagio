from django.contrib.auth.base_user import BaseUserManager

from apps.core.managers import ActiveManager

from .enums import Profile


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
