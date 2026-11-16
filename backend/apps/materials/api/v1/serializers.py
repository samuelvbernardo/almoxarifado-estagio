from apps.core.serializers import SoftDeleteModelSerializer
from apps.materials.models import Category, Materials
from rest_framework import serializers
from django.utils.translation import gettext_lazy as _
from apps.materials.enums import UnitOfMeasure
from apps.materials.models import Materials


class CategorySerializer(SoftDeleteModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "is_active", "created_at", "updated_at"]
        read_only_fields = ["is_active"]





class MaterialsSerializer(SoftDeleteModelSerializer):
    codigo = serializers.CharField(read_only=True)

    class Meta:
        model = Materials
        fields = [
            "id", "codigo", "descricao", "categoria", "unidade", "estoque_minimo",
            "localizacao", "saldo_atual", "custo_medio",
            "is_active", "created_at", "updated_at",
        ]
        read_only_fields = ["is_active", "saldo_atual", "custo_medio"]  # RN01
        extra_kwargs = {
            # RN05: o campo só aceita categorias ativas (o queryset vem do ActiveManager)
            "categoria": {"error_messages": {"does_not_exist": _("Selecione uma categoria ativa.")}},
        }

    def validate(self, attrs):
        attrs = super().validate(attrs)
        # Em PATCH, completa com os valores atuais do objeto
        unidade = attrs.get("unidade", getattr(self.instance, "unidade", None))
        minimo = attrs.get("estoque_minimo", getattr(self.instance, "estoque_minimo", None))
        if minimo is not None and not Materials.estoque_minimo_valido(unidade, minimo):
            raise serializers.ValidationError({
                "estoque_minimo": _("A unidade %(un)s aceita apenas números inteiros.")
                % {"un": UnitOfMeasure(unidade).label}
            })
        return attrs