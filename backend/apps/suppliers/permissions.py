from rest_framework.permissions import BasePermission

from apps.users.enums import Profile

# Perfis que acessam o cadastro de fornecedores (critério 7)
PERFIS_PERMITIDOS = (Profile.ADMIN, Profile.STOREKEEPER)


class PodeGerenciarFornecedores(BasePermission):
    """Só Almoxarife e Administrador acessam o cadastro de fornecedores."""

    message = "Seu perfil não tem acesso ao cadastro de fornecedores."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.profile in PERFIS_PERMITIDOS)