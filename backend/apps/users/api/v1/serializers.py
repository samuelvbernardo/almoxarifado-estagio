from django.contrib.auth.password_validation import validate_password
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from apps.users.models import User


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(label=_("E-mail"))
    password = serializers.CharField(label=_("Senha"), write_only=True)


class MeSerializer(serializers.ModelSerializer):
    profile_display = serializers.CharField(source="get_profile_display", read_only=True)

    class Meta:
        model = User
        fields = ["id", "email", "name", "profile", "profile_display", "sector"]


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
