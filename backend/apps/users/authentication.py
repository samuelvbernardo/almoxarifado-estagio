from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.authentication import SessionAuthentication
from rest_framework_simplejwt.authentication import JWTAuthentication

ACCESS_COOKIE = "access"
REFRESH_COOKIE = "refresh"
# O refresh só é enviado para as rotas de autenticação.
REFRESH_COOKIE_PATH = "/api/v1/auth/"


class CookieJWTAuthentication(JWTAuthentication):
    """Lê o JWT do cookie httpOnly e, como o cookie vai sozinho, exige o token CSRF (header X-CSRFToken)."""

    def authenticate(self, request):
        raw_token = request.COOKIES.get(ACCESS_COOKIE)
        if raw_token is None:
            return None
        token = self.get_validated_token(raw_token)
        SessionAuthentication().enforce_csrf(request)
        return self.get_user(token), token


class CookieJWTScheme(OpenApiAuthenticationExtension):
    """Descreve o cookie de acesso no OpenAPI."""

    target_class = CookieJWTAuthentication
    name = "cookieAuth"

    def get_security_definition(self, auto_schema):
        return {"type": "apiKey", "in": "cookie", "name": ACCESS_COOKIE}
