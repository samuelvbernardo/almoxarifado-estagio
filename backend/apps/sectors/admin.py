from django.contrib import admin

from apps.core.admin import SoftDeleteAdmin
from apps.sectors.models import Sector


@admin.register(Sector)
class SectorAdmin(SoftDeleteAdmin):
    list_display = ["name", "is_active"]
    search_fields = ["name"]
