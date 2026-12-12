from django.contrib import admin

from apps.core.admin import ReadOnlyAdmin
from apps.stock.models import StockMovement


@admin.register(StockMovement)
class StockMovementAdmin(ReadOnlyAdmin):
    list_display = [
        "material",
        "movement_type",
        "quantity",
        "unit_value",
        "balance_after",
        "average_cost_after",
        "created_at",
        "created_by",
    ]
    list_filter = ["movement_type", "created_at"]
    search_fields = ["material__descricao"]
    
def has_view_permission(self, request, obj=None):
    return True