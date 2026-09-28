from .base import *

DEBUG = False

# O HTTPS (RNF11) termina no proxy da hospedagem, que avisa o Django pelo header abaixo.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
CSRF_COOKIE_SECURE = True
