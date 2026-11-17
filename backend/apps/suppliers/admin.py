from django.contrib import admin

from apps.core.admin import SoftDeleteAdmin
from apps.suppliers.models import Suppliers


@admin.register(Suppliers)
class SuppliersAdmin(SoftDeleteAdmin):
    list_display = ["razao_social", "is_active"]
    search_fields = ["razao_social"]

