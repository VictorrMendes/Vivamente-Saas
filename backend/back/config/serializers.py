class OwnerWriteMixin:
    """Escrita feita pelo terapeuta dono do recurso.

    `professional` continua aparecendo na resposta, mas nunca é aceito na entrada: o dono é
    sempre quem está logado (a regra de negócio o define). O ADMIN usa o serializer sem este
    mixin e informa o profissional.
    """

    def get_extra_kwargs(self):
        extra_kwargs = super().get_extra_kwargs()
        extra_kwargs["professional"] = {**extra_kwargs.get("professional", {}), "read_only": True}
        return extra_kwargs
