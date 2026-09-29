from django.contrib.admin.models import LogEntry

from .models import AccessLog


def record_action(user, obj, action_flag, message):
    """RN15: grava no histórico do admin uma ação feita pela API. O admin grava as dele sozinho."""
    LogEntry.objects.log_actions(user_id=user.pk, queryset=[obj], action_flag=action_flag, change_message=message)


def record_access(email, result, user=None):
    """RN16: grava uma tentativa de login e o resultado."""
    AccessLog.objects.create(email=email, result=result, user=user)
