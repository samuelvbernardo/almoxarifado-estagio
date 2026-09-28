from django.utils.translation import gettext_lazy as _
from rest_framework import permissions


def HasProfile(*profiles):
    """Libera a view só para os perfis indicados.

    Uso: permission_classes = [HasProfile(Profile.ADMIN)] para o que é só do administrador (ex.: usuários);
    permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER)] para o resto.
    """

    class Permission(permissions.BasePermission):
        message = _("Seu perfil não tem acesso a esta ação.")

        def has_permission(self, request, view):
            return request.user.is_authenticated and request.user.profile in profiles

    return Permission
