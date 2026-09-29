"""Login com bloqueio depois de 5 senhas erradas seguidas (RNF10) e registro de cada tentativa (RN16).

Vale para a API e para o admin."""

from datetime import timedelta

from django.contrib.auth.backends import ModelBackend
from django.core.cache import cache
from django.core.exceptions import PermissionDenied
from django.utils import timezone

from apps.logs.enums import AccessResult
from apps.logs.services import record_access

MAX_ATTEMPTS = 5
LOCK_TIME = timedelta(minutes=15)


def locked_until(email):
    """Até quando o e-mail está bloqueado, ou None."""
    return cache.get(f"login-lock:{email.lower()}")


class LockoutBackend(ModelBackend):
    def authenticate(self, request, username=None, password=None, **kwargs):
        email = (username or kwargs.get("email") or "").lower()
        if locked_until(email):
            record_access(email, AccessResult.LOCKED)
            raise PermissionDenied  # bloqueado: nem confere a senha

        user = super().authenticate(request, username=email, password=password)
        fails_key = f"login-fails:{email}"
        if user is None:
            record_access(email, AccessResult.FAILURE)
            fails = cache.get(fails_key, 0) + 1
            cache.set(fails_key, fails, LOCK_TIME.total_seconds())
            if fails >= MAX_ATTEMPTS:
                cache.set(f"login-lock:{email}", timezone.now() + LOCK_TIME, LOCK_TIME.total_seconds())
                cache.delete(fails_key)
        else:
            record_access(email, AccessResult.SUCCESS, user)
            cache.delete(fails_key)
        return user
