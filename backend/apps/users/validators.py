from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _


class PasswordCharactersValidator:
    """RNF14: senha com pelo menos uma letra maiúscula, uma minúscula, um número e um caractere especial.

    Entra em AUTH_PASSWORD_VALIDATORS, então vale na API, no admin e no `changepassword`.
    """

    message = _("A senha precisa ter pelo menos uma letra maiúscula, uma minúscula, um número e um caractere especial (ex.: ! @ # $).")

    def validate(self, password, user=None):
        has_upper = any(char.isupper() for char in password)
        has_lower = any(char.islower() for char in password)
        has_digit = any(char.isdigit() for char in password)
        has_special = any(not char.isalnum() for char in password)
        if not (has_upper and has_lower and has_digit and has_special):
            raise ValidationError(self.message, code="password_missing_characters")

    def get_help_text(self):
        return self.message
