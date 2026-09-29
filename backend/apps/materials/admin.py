from django.contrib import admin

from apps.core.admin import SoftDeleteAdmin
from apps.materials.models import Category


@admin.register(Category)
class CategoryAdmin(SoftDeleteAdmin):
    list_display = ["name", "is_active"]
    search_fields = ["name"]
