"""Limites de tamanho dos campos de texto livre (TextField não tem limite no banco).

Espelhados no front (Plataforma: src/lib/fieldLimits.ts; Loja: src/lib/field-limits.ts):
mudou aqui, mude lá. CharField/EmailField já são limitados pelo próprio model.
"""

MESSAGE_MAX = 2000          # mensagem de lead / pedido institucional / solicitação de agendamento
NOTES_MAX = 2000            # observações (consulta, cliente, pacote)
BIO_MAX = 2000              # bio do profissional
DESCRIPTION_MAX = 1000      # descrição de serviço / pacote
PAYMENT_DESCRIPTION_MAX = 500
PHOTO_URL_MAX = 500            # foto por endereço (http/https)
PHOTO_DATA_URL_MAX = 160_000   # foto enviada pela plataforma, já reduzida (data URL, cerca de 120 KB)
VALIDITY_DAYS_MAX = 3650   # validade de pacote: até 10 anos (evita estouro de data)
CLINICAL_BLOCK_MAX = 50_000     # cada um dos 4 blocos do prontuário (o que o terapeuta vê no contador)
# Teto do JSON gravado: 4 blocos de 50 mil no pior caso de escape (\uXXXX = 6 caracteres cada) + chaves.
# É só trava contra abuso; o limite de verdade, por bloco, é validado em ClinicalRecordWriteSerializer.
CLINICAL_CONTENT_MAX = 4 * CLINICAL_BLOCK_MAX * 6 + 1_000
