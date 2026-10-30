from rest_framework import serializers

from apps.core.serializers import SoftDeleteModelSerializer  # ajuste o caminho se for outro
from apps.suppliers.models import Suppliers
from apps.suppliers.validators import normalizar_cnpj, validar_cnpj


class SupplierSerializer(SoftDeleteModelSerializer):
    class Meta:
        model = Suppliers
        fields = [
            "id", "razao_social", "cnpj", "telefone", "email", "is_active",
            "created_by", "updated_by", "created_at", "updated_at",
        ]
        read_only_fields = ["is_active", "created_by", "updated_by", "created_at", "updated_at"]
        extra_kwargs = {
            # 18 = CNPJ com máscara (14 + . . / -); o validate_cnpj limpa antes de salvar
            "cnpj": {"max_length": 18, "validators": []},
        }

    def validate_cnpj(self, valor):
        validar_cnpj(valor)  # RN06: formato, CPF recusado e dígito verificador
        cnpj = normalizar_cnpj(valor)

        # RN06: único mesmo com o fornecedor inativo (por isso all_objects, não objects)
        qs = Suppliers.all_objects.filter(cnpj=cnpj)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Já existe um fornecedor com este CNPJ.")
        return cnpj