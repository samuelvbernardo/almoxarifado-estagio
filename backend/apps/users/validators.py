from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _


class PasswordCharactersValidator:
    """RNF14: senha com pelo menos uma letra maiúscula, uma minúscula, um número e um caractere especial."""

    def validate(self, password, user=None):
        missing = []
        if not any(char.isupper() for char in password):
            missing.append(_("letra maiúscula"))
        if not any(char.islower() for char in password):
            missing.append(_("letra minúscula"))
        if not any(char.isdigit() for char in password):
            missing.append(_("número"))
        if not any(not char.isalnum() for char in password):
            missing.append(_("caractere especial (ex.: ! @ # $)"))

        if missing:
            message = _("A senha precisa conter: %(itens)s.") % {
                "itens": ", ".join(str(item) for item in missing)
            }
            raise ValidationError(message, code="password_missing_characters")

    def get_help_text(self):
        return _(
            "A senha precisa ter pelo menos uma letra maiúscula, uma minúscula, um número e um caractere especial (ex.: ! @ # $)."
        )