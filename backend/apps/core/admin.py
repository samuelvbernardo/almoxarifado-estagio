from django.contrib import admin
from django.utils.translation import gettext_lazy as _
from unfold.admin import ModelAdmin

AUDIT_FIELDS = ["created_at", "created_by", "updated_at", "updated_by"]


class SoftDeleteAdmin(ModelAdmin):
    """Cadastro no admin (RN05): mostra ativos e inativos, inativa/reativa em vez de excluir e preenche a auditoria."""

    list_filter = ["is_active"]
    readonly_fields = ["is_active", *AUDIT_FIELDS]
    actions = ["inactivate", "reactivate"]

    def get_queryset(self, request):
        return self.model.all_objects.all()

    def has_delete_permission(self, request, obj=None):
        return False  # nunca apaga de verdade; some também a ação "Excluir selecionados"

    def save_model(self, request, obj, form, change):
        if not change:
            obj.created_by = request.user
        obj.updated_by = request.user
        super().save_model(request, obj, form, change)

    @admin.action(description=_("Inativar selecionados"))
    def inactivate(self, request, queryset):
        self._set_active(request, queryset, False, _("Inativado."))

    @admin.action(description=_("Reativar selecionados"))
    def reactivate(self, request, queryset):
        self._set_active(request, queryset, True, _("Reativado."))

    def _set_active(self, request, queryset, is_active, message):
        for obj in queryset:
            obj.is_active = is_active
            obj.updated_by = request.user
            obj.save(update_fields=["is_active", "updated_by", "updated_at"])
            self.log_change(request, obj, str(message))


class ReadOnlyAdmin(ModelAdmin):
    """Estoque no admin: só consulta. Tudo que mexe no saldo passa pelo núcleo (RN01, RN03)."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
