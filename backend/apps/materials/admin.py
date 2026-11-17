from django.contrib import admin

from apps.core.admin import SoftDeleteAdmin
from apps.materials.models import Category, Materials


@admin.register(Category)
class CategoryAdmin(SoftDeleteAdmin):
    list_display = ["name", "is_active"]
    search_fields = ["name"]

@admin.register(Materials)
class MaterialsAdmin(SoftDeleteAdmin):
    list_display = ["descricao", "is_active"]
    search_fields = ["descricao"]