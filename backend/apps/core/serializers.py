from django.db import models
from rest_framework import serializers
from rest_framework.validators import UniqueValidator


class SoftDeleteModelSerializer(serializers.ModelSerializer):
    """Serializer de cadastro: a checagem de "já existe" também considera os inativos,
    e texto não diferencia maiúsculas ("Limpeza" repete "limpeza").

    Sem isto, repetir o nome de um cadastro inativo passaria na validação e quebraria no banco (erro 500).
    """

    # ponytail: cobre campos unique=True; unique_together/UniqueConstraint em cadastro precisam do mesmo ajuste.
    def build_standard_field(self, field_name, model_field):
        field_class, field_kwargs = super().build_standard_field(field_name, model_field)
        for validator in field_kwargs.get("validators", []):
            if isinstance(validator, UniqueValidator):
                validator.queryset = model_field.model.all_objects
                if isinstance(model_field, models.CharField):
                    validator.lookup = "iexact"
        return field_class, field_kwargs
