# Como trabalhar neste projeto

Guia único para quem desenvolve aqui, pessoa ou agente de IA. O exemplo completo a copiar é o cadastro de **Categorias**:
`backend/apps/materials/` e, no front, `services/categories.ts` + `features/categories/`; os testes em `apps/materials/tests/test_categories.py` e `frontend/e2e/categorias.spec.ts`.

Requisitos (RFs, RNs, RNFs): [documento de requisitos](docs/requisitos.pdf). Como rodar e estrutura geral: [README](README.md).

## Regras que não podem ser quebradas

1. **Saldo e custo médio só mudam pelo núcleo de estoque** (`apps/stock/services.py`), numa `transaction.atomic()` com o material travado por `select_for_update()`. Nenhuma outra parte do código altera `Material.balance` (saldo) ou `Material.average_cost` (custo médio) (RN01, RN02).
2. **Movimentação, entrada e saída nunca são apagadas nem editadas** (RN03): o viewset delas não expõe `destroy` nem `update`, e no admin elas usam `ReadOnlyAdmin`.
3. **Todo endpoint declara `permission_classes`** com `HasProfile(...)`. A única exceção é `/auth/`: login, renovação e logout usam `AllowAny`, e `me` e `password` usam `IsAuthenticated`, porque valem para qualquer usuário logado. Esconder botão no front não é permissão (RNF07).
4. **Código em inglês; texto que o usuário vê em português, dentro de `_()`** (`from django.utils.translation import gettext_lazy as _`). Sem arquivos `.po` para o nosso código. A única exceção é `backend/locale/`, com a tradução do tema do admin (unfold), que não traz a sua.
5. **Mudou a API → rode `npm run types`** no front e faça commit do `src/types/api.ts`. A diferença nesse arquivo mostra no PR o que mudou na API.
6. **Toda RN do cartão tem pelo menos um teste.**
7. **Segredos só em `envs/*/.env.local` ou `.env.production`**, que não vão para o Git. Variável nova → acrescente também no `.env.example`.
8. **Nada entra direto na `main` ou na `dev`**: sempre por pull request, com a CI passando.
9. **Nunca use `Model.clean()`**: a API não chama esse método (só o admin chama), então a regra valeria numa porta e não na outra. Regra de campo vai no campo do model (`validators=[...]`), que vale na API e no admin; o resto, no serializer ou no service.
10. **Todo model novo é registrado no admin** (`admin.py` do app): cadastro com `SoftDeleteAdmin`, estoque com `ReadOnlyAdmin`.

## Backend (Django + DRF)

```
backend/
├── config/
│   ├── settings/        base.py (comum), development.py, production.py
│   ├── router/          api.py monta /api/; api_v1.py junta os routers dos apps
│   ├── urls.py, wsgi.py, asgi.py
├── apps/
│   ├── core/            o que todo app usa, sem regra de negócio
│   │   ├── admin.py         SoftDeleteAdmin, ReadOnlyAdmin
│   │   ├── managers.py      ActiveManager (esconde os inativos)
│   │   ├── models.py        BaseModel, SoftDeleteModel
│   │   ├── exceptions.py    formato único de erro
│   │   ├── permissions.py   HasProfile
│   │   ├── serializers.py   SoftDeleteModelSerializer
│   │   └── viewsets.py      SoftDeleteModelViewSet
│   ├── users/           User, Profile (Administrador e Almoxarife), login (JWT em cookie), backends.py (bloqueio de login)
│   ├── sectors/         Sector (destino das saídas)
│   ├── materials/       Category (o exemplo) e Material
│   ├── suppliers/       Supplier
│   ├── stock/           StockMovement, StockEntry, StockExit, o núcleo (services.py) e as consultas e relatórios (selectors.py)
│   └── logs/            registro de ações (RN15) e de acessos (RN16), consultados no admin
└── requirements/        base.txt, development.txt (+ testes), production.txt (+ gunicorn)
```

Os apps já existem. Os que ainda não têm código trazem, no topo de cada arquivo, o que vai nele e quais RNs cobrir. Todo app segue o mesmo molde:

| Arquivo | O que vai nele |
|---|---|
| `models.py` | Herda `BaseModel` (ou `SoftDeleteModel`, se for cadastro). `verbose_name` em português em todo campo e no `Meta`. O que nunca pode quebrar vira restrição no banco (`unique`, `CheckConstraint`). Nome de cadastro que não se repete: `unique=True` + `UniqueConstraint(Lower("name"))`, como em `Category` ("já existe" não diferencia maiúsculas) |
| `enums.py` | Listas fixas (`models.TextChoices`), ex.: `Profile` em `apps/users/enums.py`. No front, viram `<Nome>Enum` em `types/api.ts` |
| `managers.py` | Managers do app, ex.: `UserManager`. O do soft delete (`ActiveManager`) fica em `apps/core/managers.py` |
| `admin.py` | Registro no admin (tema unfold). Cadastro: herda `SoftDeleteAdmin` (inativar/reativar, mostra inativos, sem excluir). Estoque: `ReadOnlyAdmin` |
| `api/v1/serializers.py` | Formato e validação de campo (obrigatório, tamanho, CNPJ). Cadastro: herda `SoftDeleteModelSerializer` |
| `api/v1/viewsets.py` | Cadastro: herda `SoftDeleteModelViewSet`. O resto: `GenericViewSet` só com as ações permitidas |
| `api/v1/router.py` | `router.register(r"recurso", RecursoViewSet)`; já está incluído em `config/router/api_v1.py` |
| `services.py` | Escrita com regra de negócio. Recebe o `user`, usa `transaction.atomic()` e levanta `django.core.exceptions.ValidationError` com mensagem em português |
| `selectors.py` | Leitura complexa (relatórios) |
| `tests/test_<assunto>.py` | pytest. A fixture `client_as(Profile.STOREKEEPER)` devolve um cliente já logado (`client.user` é o usuário) |

Onde fica cada validação: **serializer** confere o formato, **service** confere a regra que depende da situação atual (saldo, custo médio) e o **banco** garante o que nunca pode quebrar. Cadastro simples não tem service. O admin salva direto no model e não passa pelo serializer nem pelo service: por isso estoque é só leitura lá, e regra de cadastro que precisa valer no admin fica no campo do model.

| Tema | Como é |
|---|---|
| Soft delete (RN05) | Inativos somem sozinhos: `Model.objects` e a API só mostram os ativos. `Model.all_objects` enxerga todos. `DELETE` inativa; `POST .../<id>/reactivate/` reativa; `?is_active=false` lista os inativos. Chave estrangeira (ex.: movimentação → material) continua enxergando o inativo, então o histórico não quebra. Um inativo também não pode ser escolhido num cadastro novo (ex.: categoria inativa num material) |
| Auditoria (RN05) | `created_by`, `updated_by`, `created_at` e `updated_at` vêm do `BaseModel`; o `SoftDeleteModelViewSet` preenche. Em services, preencha com o `user` recebido |
| Erros | Todo erro sai como `{"message": "...", "fields": {"campo": ["..."]}}`. O que o usuário não pode ver some do `get_queryset` (vira 404) |
| Paginação | Automática: 20 por página, `?page=2`. Resposta `{count, next, previous, results}` |
| Permissão | `HasProfile(Profile.ADMIN)` no que é só do administrador (cadastro de usuários); `HasProfile(Profile.ADMIN, Profile.STOREKEEPER)` no resto |
| Labels | O front lê o nome dos campos pelo `OPTIONS` do endpoint (vem do `verbose_name`). Para mostrar o texto de uma escolha numa resposta: `reason_display = serializers.CharField(source="get_reason_display", read_only=True)` |
| Números e datas | Quantidade `DecimalField(max_digits=12, decimal_places=3)`, dinheiro `(12, 2)`, custo médio `(14, 4)`. Decimais chegam ao front como texto. Fuso America/Sao_Paulo |
| URLs | `/api/v1/<recurso>/` com barra no fim. Swagger em `/api/docs/`. Admin em `/admin/` (só o perfil Administrador) |
| Registros (RN15, RN16) | Ações em cadastro entram sozinhas no registro de ações (`SoftDeleteModelViewSet` e `SoftDeleteAdmin` gravam). Se um service alterar um cadastro, chame `record_action` de `apps/logs/services.py`. Cada tentativa de login entra no registro de acessos pelo `LockoutBackend`. Nenhum dos dois se edita ou apaga |
| Login e bloqueio (RNF10) | A API e o admin passam pelo `LockoutBackend` (`apps/users/backends.py`): 5 senhas erradas seguidas bloqueiam o e-mail por 15 minutos nas duas portas |
| Tradução do admin | Ao atualizar o `django-unfold`, textos novos podem aparecer em inglês. Instale o gettext no container (`apt-get install gettext`), rode `makemessages -l pt_BR` numa cópia do pacote para ver os textos novos, acrescente as traduções em `backend/locale/pt_BR/LC_MESSAGES/django.po` e rode `python manage.py compilemessages -l pt_BR`. Faça commit do `.po` e do `.mo` |
| Erros técnicos | Vão para a saída padrão (`LOGGING` em `config/settings/base.py`), que a hospedagem guarda. Para registrar um aviso: `logging.getLogger(__name__).warning(...)` |
| Imports | Sempre pelo caminho completo: `from apps.core.permissions import HasProfile`, `from apps.users.enums import Profile` |

## Frontend (Next.js + TypeScript)

```
frontend/src/
├── app/                  rotas; a página só monta a feature (ex.: app/(app)/categorias/page.tsx)
│   ├── login/
│   └── (app)/layout.tsx  área logada: menu por perfil (lista MENU) e botão Sair
├── components/           field.tsx e ui/ (shadcn: npx shadcn@latest add <nome>)
├── features/<feature>/   telas e componentes da funcionalidade (ex.: CategoriesPage, CategoryForm)
├── services/             tudo que fala com a API
│   ├── api.ts            cliente: api<T>(), ApiError, CSRF, renovação da sessão
│   ├── labels.ts         useLabels()
│   └── <recurso>.ts      hooks do TanStack Query do recurso (ex.: categories.ts)
├── types/api.ts          tipos da API, gerados por `npm run types`; não edite à mão (veja abaixo)
└── utils/                funções sem estado: cn.ts, form.ts (applyApiErrors)

frontend/e2e/             testes end-to-end (Playwright); veja Testes
```

- **Features não chamam a API direto**: usam os hooks de `services/<recurso>.ts`, que usam `api<Tipo>("/recurso/")` com os tipos de `components["schemas"][...]`.
- Formulário: React Hook Form + Zod. **O Zod só confere o formato**; regra de negócio é do backend. No `catch`, chame `applyApiErrors(form, error)`: cada erro vai para o seu campo.
- Labels: `const label = useLabels("/recurso/")` e depois `label("nome_do_campo")`.
- Situação e status sempre em texto, não só cor (RNF02). Tudo precisa funcionar só com teclado (RNF01): use `<button>`, `<a>`, `<select>` e `Field`, nunca `div` clicável.
- Decimais da API são texto: formate com `Intl.NumberFormat("pt-BR")`.
- Variáveis de ambiente ficam em `envs/frontend/` (o `next.config.ts` carrega o arquivo certo).

### Tipos da API (`types/api.ts`)

**Os tipos de tudo que a API recebe e devolve são gerados a partir dos serializers do backend. Nunca escreva à mão o formato de um objeto da API.** Quem define os campos é o serializer; o front só aponta para o tipo gerado.

```
serializer (backend) → OpenAPI (/api/schema/) → npm run types → types/api.ts → services/ → features/
```

Como cada coisa do backend aparece no `api.ts`:

| No backend | No `api.ts` |
|---|---|
| Serializer de Categoria | Três tipos em `components["schemas"]`: `Category` (o que a API devolve), `CategoryRequest` (o que se envia no POST e no PUT) e `PatchedCategoryRequest` (o que se envia no PATCH, tudo opcional) |
| Campo `read_only` | `readonly`, e fica fora dos tipos `...Request` |
| `verbose_name` do campo | Comentário no campo (`/** Nome */`) |
| `choices` de um `enums.py` | Tipo fechado: `ProfileEnum = "ADMIN" \| "STOREKEEPER"` |
| Paginação | `PaginatedCategoryList`: `{count, next, previous, results}` |
| Data, hora e decimal | `string` (o JSON não tem esses tipos) |
| URLs e métodos | `paths` e `operations`: parâmetros, corpo e resposta de cada chamada |

**A geração não é automática: você roda o comando.** Sempre que mudar um serializer, um endpoint ou um enum:

1. Com o backend no ar, rode `npm run types` na pasta `frontend` (ou `npm --prefix frontend run types` na raiz).
2. Corrija os erros de tipo que aparecerem no front: são os lugares que precisam acompanhar a mudança.
3. Faça commit do `api.ts` junto com a mudança (regra 5). A diferença nele mostra no PR o que mudou na API.

Se o passo 1 for esquecido, a CI acusa: a etapa **Tipos da API atualizados** gera o arquivo de novo a partir do backend e falha se ele estiver diferente do commitado.

Para usar, o `services/<recurso>.ts` dá um nome curto ao tipo gerado, e as telas importam esse nome:

```ts
export type Category = components["schemas"]["Category"];
```

O que continua escrito à mão, ou deduzido pelo TypeScript: as props dos componentes, os valores dos formulários (`z.infer<typeof schema>`) e o estado local das telas.

## Testes

| Tipo | Onde | Rodar | Exemplo a copiar |
|---|---|---|---|
| Unitário (regras e permissões da API) | `backend/apps/<app>/tests/test_<assunto>.py` | `docker compose exec backend pytest` | `apps/materials/tests/test_categories.py` |
| End-to-end (as telas num navegador) | `frontend/e2e/<tela>.spec.ts` | `npm --prefix frontend run e2e` | `frontend/e2e/categorias.spec.ts` |

- **Unitário**: escrito por quem faz a API, no mesmo PR. Um teste por RN do cartão e um por perfil (quem pode e quem recebe 403 ou 401). A fixture `client_as(Profile.STOREKEEPER)` devolve um cliente já logado.
- **End-to-end**: escrito por quem faz a tela, no mesmo PR. O Playwright abre o sistema no Chromium, em 1366×768 (RNF04), e usa a tela como uma pessoa usaria. O backend precisa estar no ar com os usuários de teste (`loaddata dev`); o front ele sobe sozinho, ou usa o `npm run dev` que já estiver rodando. Na primeira vez, instale o navegador: `npx playwright install chromium` na pasta `frontend`.
  - Cada teste começa logado: `test.use({ storageState: STOREKEEPER.session })` (ou `ADMIN`), de `e2e/users.ts`. Sem essa linha, começa deslogado.
  - Encontre os elementos como a pessoa os vê: `getByLabel("Nome", { exact: true })`, `getByRole("button", { name: "Cadastrar" })`, `getByText("Categoria cadastrada.")`. Se um elemento não tem nome acessível, falta `label` ou `aria-label` na tela, e isso também é um defeito (RNF01).
  - Os testes rodam no banco de desenvolvimento e ao mesmo tempo: use nomes únicos (`Date.now()`) e não dependa de dados criados por outro teste.
  - Para ver o navegador passo a passo: `npx playwright test --ui` na pasta `frontend`. Na CI, se falhar, o relatório fica no artefato **relatorio-e2e** da execução.

## Passo a passo de um cadastro novo (ex.: Fornecedor, RF06)

Cada parte do requisito tem o seu cartão no Trello, a sua branch e o seu PR (veja [Git](#git)). Quem faz a parte escreve os testes dela, no mesmo PR.

**Back** (`feature/RF06-fornecedores-api`)
1. `apps/suppliers/models.py`: `class Supplier(SoftDeleteModel)` → `docker compose exec backend python manage.py makemigrations suppliers`.
2. `apps/suppliers/api/v1/`: serializer e viewset copiando os de Categoria; `router.register(r"suppliers", SupplierViewSet)`. Confira à mão pelo Swagger ou pelo Postman e, nas consultas, o desempenho (RNF11).
3. `apps/suppliers/tests/test_suppliers.py`: permissão por perfil e cada RN do cartão.
4. `npm run types` e os endpoints na coleção do Postman.

**Front** (`feature/RF06-fornecedores-tela`)

5. `services/suppliers.ts` copiando `services/categories.ts`; `features/suppliers/` copiando `features/categories/`; página em `app/(app)/fornecedores/page.tsx`; item no `MENU`.
6. `frontend/e2e/fornecedores.spec.ts` copiando `categorias.spec.ts`: o caminho principal da tela e as mensagens de erro.
7. Validação no sistema rodando, com os dois perfis: os critérios de aceite do cartão, teclado (RNF01), 1366×768 (RNF04) e Chrome, Edge e Firefox (RNF05).

Se, ao validar a tela, aparecer um defeito na API, registre no cartão da API (passos, o que esperava, o que aconteceu); quem fez a API corrige num PR próprio.

## Glossário (requisito → código)

| Requisito | Código | App |
|---|---|---|
| Registro de ações, Registro de acessos | `ActionLog` (histórico do admin do Django), `AccessLog` | logs |
| Usuário; perfis Administrador, Almoxarife | `User`; `Profile.ADMIN`, `STOREKEEPER` | users |
| Setor (destino da saída) | `Sector` | sectors |
| Categoria, Material | `Category`, `Material` | materials |
| Fornecedor | `Supplier` | suppliers |
| Movimentação, Entrada, Saída | `StockMovement`, `StockEntry`, `StockExit` | stock |
| Motivos de ajuste: saldo inicial, diferença de contagem, perda, avaria, doação, outro | `INITIAL_BALANCE`, `COUNT_DIFFERENCE`, `LOSS`, `DAMAGE`, `DONATION`, `OTHER` | stock |
| Consulta de saldo, estoque mínimo, relatórios de consumo e posição | selectors | stock |

## Git

- Cada requisito tem dois cartões, um por parte, e cada cartão tem a sua branch, criada da `dev`: `feature/RF05-materiais-api` (Back) e `feature/RF05-materiais-tela` (Front). Cada uma vira um PR para a `dev`, com os testes da parte; a `dev` vai para a `main` quando o épico é validado.
- Commits: Conventional Commits (`feat(estoque): bloquear saída com saldo insuficiente`, `test(materiais): código gerado nunca muda`).
- Cada um move o próprio cartão para Done quando o seu PR entra na `dev`. O PR da API entra antes do da tela. O requisito está pronto quando o cartão da tela chega em Done (no Núcleo de estoque, que não tem tela, o do Back): critérios de aceite validados + RNs testadas + permissões por perfil verificadas + tela com teste end-to-end + CI passando.
