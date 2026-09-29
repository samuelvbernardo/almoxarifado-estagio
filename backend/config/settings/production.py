from .base import *

DEBUG = False

# O HTTPS (RNF09) termina no proxy da hospedagem, que avisa o Django pelo header abaixo.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_SECURE = True

# Arquivos do admin (CSS/JS) servidos pelo próprio Django, comprimidos e com cache.
# No desenvolvimento quem serve é o runserver.
MIDDLEWARE.insert(1, "whitenoise.middleware.WhiteNoiseMiddleware")
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
