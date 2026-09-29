from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.contrib.auth.models import Group
from django.utils.translation import gettext_lazy as _
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from apps.core.admin import AUDIT_FIELDS, SoftDeleteAdmin
from apps.users.models import User

# Grupos (usamos perfis) e tokens do login (técnicos) não se administram à mão.
admin.site.unregister([Group, OutstandingToken, BlacklistedToken])


class UserAddForm(UserCreationForm):
    class Meta:
        model = User
        fields = ["email", "name", "profile"]


class UserEditForm(UserChangeForm):
    class Meta:
        model = User
        fields = ["email", "name", "profile"]


@admin.register(User)
class UserAdmin(SoftDeleteAdmin, DjangoUserAdmin):
    """Usuários no admin: cadastro com senha, troca de senha pelo administrador e inativar/reativar."""

    form = UserEditForm
    add_form = UserAddForm
    change_password_form = AdminPasswordChangeForm
    list_display = ["name", "email", "profile", "is_active"]
    list_filter = ["profile", "is_active"]
    search_fields = ["name", "email"]
    ordering = ["name"]
    filter_horizontal = []
    readonly_fields = ["is_active", "last_login", *AUDIT_FIELDS]
    fieldsets = [
        (None, {"fields": ["email", "name", "profile", "password"]}),
        (_("Situação"), {"fields": ["is_active", "last_login", *AUDIT_FIELDS]}),
    ]
    add_fieldsets = [(None, {"fields": ["email", "name", "profile", "password1", "password2"]})]
