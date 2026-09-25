"""Regras de negócio da agenda. As views e os testes usam só estes nomes.

    rules        regras compartilhadas (dono, pacote, sobreposição, horários livres)
    recurrence   datas de uma série recorrente
    scheduling   marcar e editar consultas
    transitions  máquina de estados (confirmar, cancelar, iniciar, concluir, faltar...)
    availability horários oferecidos pelo profissional
"""
from .availability import create_availability_slot
from .rules import free_slots as list_free_slots
from .scheduling import create_appointment, update_appointment
from .transitions import ALLOWED_TRANSITIONS, transition_status

__all__ = [
    "ALLOWED_TRANSITIONS",
    "create_appointment",
    "create_availability_slot",
    "list_free_slots",
    "transition_status",
    "update_appointment",
]
