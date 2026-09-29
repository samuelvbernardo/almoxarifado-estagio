from rest_framework.metadata import SimpleMetadata


class LabelsMetadata(SimpleMetadata):
    """O OPTIONS também devolve {"labels": {"campo": "Nome em português"}}, vindo do verbose_name.

    O padrão do Django REST só descreve os campos em "actions" quando o endpoint aceita POST/PUT e
    o usuário tem permissão; sem isto, as telas só de leitura (ex.: movimentações) ficariam sem os nomes.
    """

    def determine_metadata(self, request, view):
        metadata = super().determine_metadata(request, view)
        if hasattr(view, "get_serializer"):
            metadata["labels"] = {name: field.label for name, field in view.get_serializer().fields.items()}
        return metadata
