from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext_lazy as _
from rest_framework.exceptions import ValidationError
from rest_framework.views import exception_handler as drf_exception_handler


def exception_handler(exc, context):
    """Todo erro sai no mesmo formato: {"message": "...", "fields": {"campo": ["..."]}}.

    Services podem levantar o ValidationError do Django; ele vira 400 aqui.
    """
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(exc.message_dict if hasattr(exc, "error_dict") else exc.messages)
    response = drf_exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, ValidationError):
        data = response.data
        fields = dict(data) if isinstance(data, dict) else {}
        general = fields.pop("non_field_errors", []) if isinstance(data, dict) else data
        message = " ".join(general) or _("Verifique os campos destacados.")
    else:
        fields, message = {}, response.data.get("detail", "")
    response.data = {"message": str(message), "fields": fields}
    return response
