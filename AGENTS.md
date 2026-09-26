# Como trabalhar neste projeto

Guia único para quem desenvolve aqui, pessoa ou agente de IA. O exemplo completo a copiar é o cadastro de **Categorias**:
`backend/catalog/` e `frontend/src/features/categories/`.

Requisitos (RFs, RNs, RNFs): [documento de requisitos](https://claude.ai/code/artifact/a4765610-85a8-4d34-bc4a-841c9b19b269). Como rodar: [README](README.md).

## Regras que não podem ser quebradas

1. **Saldo e custo médio só mudam dentro do service de estoque** (`stock/services.py`), numa `transaction.atomic()` com o material travado por `select_for_update()`. Nenhuma outra parte do código altera `Material.balance` (saldo) ou `Material.average_cost` (custo médio) (RN01, RN02).
2. **Movimentação, entrada, requisição e entrega nunca são apagadas nem editadas pela API** (RN03). O viewset delas não expõe `destroy` nem `update`.
3. **Todo endpoint declara `permission_classes`** com `HasProfile(...)`. Esconder botão no front não é permissão (RNF07).
4. **Código em inglês; texto que o usuário vê em português, dentro de `_()`** (`from django.utils.translation import gettext_lazy as _`). Sem arquivos `.po`.
5. **Mudou a API → rode `npm run types`** no front e faça commit do `src/types/api.ts`. A diferença nesse arquivo mostra no PR o que mudou na API.
6. **Toda RN do cartão tem pelo menos um teste.**
7. **Nada entra direto na `main` ou na `dev`**: sempre por pull request, com a CI passando.

## Backend (Django + DRF)

```
backend/
├── config/            settings.py, urls.py e router/ (api.py monta /api/, api_v1.py junta os apps)
├── core/              o que todo app usa, sem regra de negócio
│   ├── models.py      BaseModel, SoftDeleteModel
│   └── api.py         exception_handler, HasProfile, SoftDeleteModelViewSet
├── accounts/          User, Sector, Profile, login
└── catalog/           Category (o exemplo)
```

Todo app segue o mesmo molde (crie o arquivo só quando precisar dele):

| Arquivo | O que vai nele |
|---|---|
| `models.py` | Herda `BaseModel` (ou `SoftDeleteModel`, se for cadastro). `verbose_name` em português em todo campo e no `Meta`. O que nunca pode quebrar vira restrição no banco (`unique`, `CheckConstraint`) |
| `api/v1/serializers.py` | Formato e validação de campo (obrigatório, tamanho, CNPJ) |
| `api/v1/viewsets.py` | Cadastro: herda `SoftDeleteModelViewSet`. O resto: `GenericViewSet` só com as ações permitidas |
| `api/v1/router.py` | `routers.SimpleRouter()`, `register(...)`, `urlpatterns = router.urls` |
| `services.py` | Escrita com regra de negócio (estoque, mudança de status da requisição). Recebe o `user`, usa `transaction.atomic()` e levanta `django.core.exceptions.ValidationError` com mensagem em português |
| `selectors.py` | Leitura complexa (relatórios RF16, RF17) |
| `tests.py` | pytest. Use a fixture `client_as(Profile.STOREKEEPER)`, que devolve um cliente já logado (`client.user` é o usuário) |

Onde fica cada validação: **serializer** confere o formato, **service** confere a regra que depende da situação atual (saldo, status, setor do gestor) e o **banco** garante o que nunca pode quebrar. Cadastro simples não tem service.

| Tema | Como é |
|---|---|
| Soft delete (RN05) | `DELETE` inativa; `POST .../<id>/reactivate/` reativa; `?is_active=true` filtra. Nada é escondido automaticamente. `is_active` é só leitura no serializer |
| Auditoria (RN05) | `created_by`, `updated_by`, `created_at` e `updated_at` vêm do `BaseModel`; o `SoftDeleteModelViewSet` preenche. Em services, preencha com o `user` recebido |
| Erros | Todo erro sai como `{"message": "...", "fields": {"campo": ["..."]}}`. O que o usuário não pode ver some do `get_queryset` (vira 404) |
| Paginação | Automática: 20 por página, `?page=2`. Resposta `{count, next, previous, results}` |
| Permissão | `permission_classes = [HasProfile(Profile.ADMIN, Profile.STOREKEEPER, read_all=True)]`. `read_all` libera GET para qualquer usuário logado. Filtro por setor no `get_queryset` |
| Labels | O front lê o nome dos campos pelo `OPTIONS` do endpoint (vem do `verbose_name`). Para mostrar o texto de uma escolha numa resposta: `status_display = serializers.CharField(source="get_status_display", read_only=True)` |
| Números e datas | Quantidade `DecimalField(max_digits=12, decimal_places=3)`, dinheiro `(12, 2)`, custo médio `(14, 4)`. Decimais chegam ao front como texto. Fuso America/Sao_Paulo |
| URLs | `/api/v1/<recurso>/` com barra no fim. Swagger em `/api/docs/` |

App novo (ex.: `stock`): `docker compose exec backend python manage.py startapp stock`, apague `admin.py` e `views.py`, crie `api/v1/`, adicione o app em `INSTALLED_APPS` e inclua o router em `config/router/api_v1.py`.

## Frontend (Next.js + TypeScript)

```
frontend/src/
├── app/                   rotas; a página só monta a feature (ex.: app/(app)/categorias/page.tsx)
│   ├── login/
│   └── (app)/layout.tsx   área logada: menu por perfil (lista MENU) e botão Sair
├── features/<feature>/    api.ts (hooks do TanStack Query) + componentes da tela
├── lib/api.ts             api(), applyApiErrors(), useLabels()
├── components/field.tsx   campo com label e erro acessíveis
├── components/ui/         shadcn/ui (novo componente: npx shadcn@latest add <nome>)
└── types/api.ts           gerado por `npm run types`; não edite à mão
```

- Chame a API só por `api<Tipo>("/recurso/")`, com os tipos de `components["schemas"][...]`. Ele envia o CSRF, renova a sessão e transforma erros em `ApiError`.
- Formulário: React Hook Form + Zod. **O Zod só confere o formato**; regra de negócio é do backend. No `catch`, chame `applyApiErrors(form, error)`: cada erro vai para o seu campo.
- Labels: `const label = useLabels("/recurso/")` e depois `label("nome_do_campo")`.
- Situação e status sempre em texto, não só cor (RNF02). Tudo precisa funcionar só com teclado (RNF01): use `<button>`, `<a>`, `<select>` e `Field`, nunca `div` clicável.
- Decimais da API são texto: formate com `Intl.NumberFormat("pt-BR")`.

## Passo a passo de um cadastro novo (ex.: Fornecedor)

1. `catalog/models.py`: `class Supplier(SoftDeleteModel)` → `docker compose exec backend python manage.py makemigrations`.
2. Serializer e viewset copiando os de Categoria; `router.register(r"suppliers", SupplierViewSet)`.
3. `tests.py`: permissão por perfil + cada RN do cartão → `docker compose exec backend pytest`.
4. `npm run types`.
5. `features/suppliers/` copiando `features/categories/`; página em `app/(app)/fornecedores/page.tsx`; item no `MENU`.

## Glossário (requisito → código)

| Requisito | Código | App |
|---|---|---|
| Usuário, Setor | `User`, `Sector` | accounts |
| Perfis: Administrador, Almoxarife, Gestor, Solicitante | `Profile.ADMIN`, `STOREKEEPER`, `MANAGER`, `REQUESTER` | accounts |
| Categoria, Material, Fornecedor | `Category`, `Material`, `Supplier` | catalog |
| Movimentação, Entrada | `StockMovement`, `StockEntry` | stock |
| Requisição, Item da requisição, Entrega | `Requisition`, `RequisitionItem`, `Delivery` | requisitions |
| Status: Pendente, Aprovada, Recusada, Cancelada, Atendida em parte, Atendida | `PENDING`, `APPROVED`, `REJECTED`, `CANCELED`, `PARTIAL`, `FULFILLED` | requisitions |
| Motivos de ajuste: saldo inicial, diferença de contagem, perda, avaria, doação, outro | `INITIAL_BALANCE`, `COUNT_DIFFERENCE`, `LOSS`, `DAMAGE`, `DONATION`, `OTHER` | stock |

## Git

- Branch por cartão, criada da `dev`: `feature/RF05-materiais`. PR para a `dev`; a `dev` vai para a `main` quando o épico é validado.
- Commits: Conventional Commits (`feat(estoque): bloquear saída com saldo insuficiente`).
- Pronto = critérios de aceite do cartão + RNs testadas + permissões por perfil verificadas + CI passando.
