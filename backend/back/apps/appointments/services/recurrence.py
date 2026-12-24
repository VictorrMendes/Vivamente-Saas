"""Datas de uma série recorrente: mesmo dia da semana (ou do mês) e mesmo horário, a partir da 1ª consulta."""
import calendar
from datetime import timedelta

from django.utils import timezone


def _add_months(dt, months):
    month = dt.month - 1 + months
    year, month = dt.year + month // 12, month % 12 + 1
    return dt.replace(year=year, month=month, day=min(dt.day, calendar.monthrange(year, month)[1]))


# Cada passo conta a partir da 1ª data (não da anterior): dia 31 vira 30 ou 28 no mês curto,
# mas volta ao 31 quando o mês comporta.
_STEPS = {
    "WEEKLY": lambda dt, i: dt + timedelta(weeks=i),
    "BIWEEKLY": lambda dt, i: dt + timedelta(weeks=2 * i),
    "MONTHLY": _add_months,
}


def series_periods(starts_at, ends_at, recurrence, occurrences):
    """Os (início, fim) de todas as consultas da série, contando a primeira.

    Sem recorrência (occurrences = 1) devolve só a própria consulta. A conta é no horário
    local, para a consulta das 10h continuar às 10h mesmo se o fuso mudar de horário de verão.
    """
    periods = [(starts_at, ends_at)]
    if occurrences > 1:
        step = _STEPS[recurrence]
        local_start, local_end = timezone.localtime(starts_at), timezone.localtime(ends_at)
        periods += [(step(local_start, i), step(local_end, i)) for i in range(1, occurrences)]
    return periods
