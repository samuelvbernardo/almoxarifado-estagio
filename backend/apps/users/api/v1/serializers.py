from django.contrib.auth.password_validation import validate_password
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from apps.core.serializers import SoftDeleteModelSerializer
from apps.users.models import User


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(label=_("E-mail"))
    password = serializers.CharField(label=_("Senha"), write_only=True)


class MeSerializer(serializers.ModelSerializer):
    profile_display = serializers.CharField(source="get_profile_display", read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "name", "profile", "profile_display"]


class PasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(label=_("Senha atual"), write_only=True)
    new_password = serializers.CharField(label=_("Nova senha"), write_only=True)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError(_("Senha atual incorreta."))
        return value

    def validate_new_password(self, value):
        validate_password(value, self.context["request"].user)
        return value


class UserSerializer(SoftDeleteModelSerializer):
    password = serializers.CharField(label=_("Senha"), write_only=True)
    profile_display = serializers.CharField(source="get_profile_display", read_only=True)
    status_display = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "profile",
            "profile_display",
            "password",
            "is_active",
            "status_display",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["is_active"]

    def get_fields(self):
        fields = super().get_fields()
        if self.instance is not None:
            fields["password"].required = False
        return fields

    def get_status_display(self, obj) -> str:
        return _("Ativo") if obj.is_active else _("Inativo")

    def validate_email(self, value):
        normalized = value.lower()
        qs = User.all_objects.filter(email=normalized)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError(_("Já existe um usuário cadastrado com este e-mail."))
        return normalized

    def validate_password(self, value):
        user = self.instance or User(
            email=self.initial_data.get("email", ""),
            name=self.initial_data.get("name", ""),
        )
        validate_password(value, user)
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop("password", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance