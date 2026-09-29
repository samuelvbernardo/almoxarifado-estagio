from django.contrib import admin
from django.utils.text import capfirst
from django.utils.translation import gettext_lazy as _

from apps.core.admin import ReadOnlyAdmin
from apps.logs.models import AccessLog, ActionLog


@admin.register(ActionLog)
class ActionLogAdmin(ReadOnlyAdmin):
    list_display = ["action_time", "user", "kind", "record", "action", "message"]
    list_filter = ["action_flag", "content_type", "user"]
    search_fields = ["object_repr"]
    date_hierarchy = "action_time"

    @admin.display(description=_("Cadastro"))
    def kind(self, obj):
        return capfirst(obj.content_type.name) if obj.content_type else ""

    @admin.display(description=_("Registro"))
    def record(self, obj):
        return obj.object_repr

    @admin.display(description=_("Ação"))
    def action(self, obj):
        return obj.get_action_flag_display()

    @admin.display(description=_("Mensagem"))
    def message(self, obj):
        return obj.get_change_message()


@admin.register(AccessLog)
class AccessLogAdmin(ReadOnlyAdmin):
    list_display = ["created_at", "email", "result", "user"]
    list_filter = ["result"]
    search_fields = ["email"]
    date_hierarchy = "created_at"
