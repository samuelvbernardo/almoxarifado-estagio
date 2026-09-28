from django.utils.translation import gettext_lazy as _
from rest_framework import permissions


def HasProfile(*profiles, read_all=False):
    """Libera a view só para os perfis indicados. Com read_all=True, qualquer usuário logado pode ler (GET).

    Uso: permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER, read_all=True)]
    """

    class Permission(permissions.BasePermission):
        message = _("Seu perfil não tem acesso a esta ação.")

        def has_permission(self, request, view):
            user = request.user
            if not user.is_authenticated:
                return False
            return user.profile in profiles or (read_all and request.method in permissions.SAFE_METHODS)

    return Permission
