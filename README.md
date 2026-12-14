# Almoxarifado

[![CI](https://github.com/samuelvbernardo/almoxarifado-estagio/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/samuelvbernardo/almoxarifado-estagio/actions/workflows/ci.yml)

Sistema web de controle de estoque do almoxarifado central: cadastros, entradas, saídas para os setores, ajustes, saldo e relatórios. Substitui o controle feito num sistema desktop por uma aplicação acessível pelo navegador, com perfis de acesso e histórico de tudo que acontece.

| Documento | Para quê |
|---|---|
| [Documento de requisitos](docs/requisitos.pdf) | O que o sistema faz: requisitos funcionais (RF), regras de negócio (RN) e não funcionais (RNF). Quando um requisito muda, o PDF é exportado de novo e entra por PR |
| [AGENTS.md](AGENTS.md) | Como programar aqui: regras que não podem ser quebradas, onde fica cada coisa, passo a passo de um cadastro novo. **Leia antes do primeiro cartão** |
| Este README | Como rodar, como entrar e como o sistema está montado |

## Sumário

1. [Tecnologias](#tecnologias)
2. [Como rodar](#como-rodar)
3. [Como entrar no sistema](#como-entrar-no-sistema)
4. [Arquitetura](#arquitetura)
5. [Estrutura de pastas](#estrutura-de-pastas)
6. [Comandos do dia a dia](#comandos-do-dia-a-dia)
7. [Testar a API no Postman](#testar-a-api-no-postman)
8. [Variáveis de ambiente](#variáveis-de-ambiente)
9. [Fluxo de trabalho no Git](#fluxo-de-trabalho-no-git)
10. [Problemas comuns](#problemas-comuns)
11. [Produção](#produção)
12. [Equipe](#equipe)

## Tecnologias

| Parte | Tecnologia |
|---|---|
| Backend | Python 3.13, Django 5.2, Django REST Framework, JWT (simplejwt) em cookie |
| Banco | PostgreSQL 17 |
| Admin | Admin do Django com o tema [unfold](https://unfoldadmin.com/), traduzido para português |
| Documentação da API | OpenAPI gerado pelo drf-spectacular, com Swagger |
| Frontend | Next.js 16 (App Router), React 19, TypeScript |
| Dados no front | TanStack Query (chamadas e cache), tipos gerados do OpenAPI (openapi-typescript) |
| Formulários | React Hook Form + Zod |
| Visual | Tailwind CSS 4 + componentes [shadcn/ui](https://ui.shadcn.com/) |
| Testes e CI | pytest (backend), Playwright (end-to-end), ESLint e build (front), GitHub Actions |
| Ambiente | Docker Compose para banco e backend; o front roda direto no Node |

## Como rodar

### Pré-requisitos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto
- [Node.js 22](https://nodejs.org/)
- Git

### Primeira vez

Na raiz do projeto:

```bash
# 1. Variáveis de ambiente de desenvolvimento (os valores de exemplo já funcionam)
cp envs/backend/.env.example envs/backend/.env.local
cp envs/frontend/.env.example envs/frontend/.env.local

# 2. Banco e backend. Na subida, o backend aplica as migrations sozinho.
docker compose up -d

# 3. Usuários de teste (Administrador e Almoxarife)
docker compose exec backend python manage.py loaddata dev

# 4. Dependências do front e o navegador dos testes end-to-end
cd frontend
npm install
npx playwright install chromium
cd ..
```

### Dia a dia

Um comando sobe tudo, de qualquer pasta do projeto:

```bash
npm run dev:all
```

Ele sobe o banco e o backend no Docker (se já estiverem no ar, não faz nada) e depois o front, que recarrega sozinho ao salvar um arquivo. Para parar o front, `Ctrl+C`. Para parar o banco e o backend, `docker compose stop`.

> O `package.json` da raiz é só esse atalho. Não rode `npm install` na raiz: as dependências do front ficam em `frontend/`.

### Endereços

| O quê | Endereço |
|---|---|
| **Sistema** | http://localhost:3000 |
| Admin do Django | http://localhost:3000/admin/ |
| Documentação da API (Swagger) | http://localhost:3000/api/docs/ |
| Backend direto (sem passar pelo front) | http://localhost:8000 |

Use sempre o endereço da porta 3000: o front repassa a API e o admin para o backend (veja [Arquitetura](#arquitetura)).

## Como entrar no sistema

### Usuários de teste

Criados pelo passo 3 da [primeira vez](#primeira-vez). Os dois usam a senha `Senha-dev-123`.

| E-mail | Perfil | O que pode fazer |
|---|---|---|
| `admin@dev.local` | Administrador | Tudo no sistema, mais o admin do Django: cadastrar usuários, redefinir senhas, consultar os registros de ações e de acessos |
| `almoxarife@dev.local` | Almoxarife | Cadastros e estoque pelo sistema. Não entra no admin do Django e não cadastra usuários |

Esses usuários só existem no desenvolvimento. A senha de teste é anterior à regra de senha forte e continua valendo; senhas novas precisam seguir a regra abaixo.

### Onde cada perfil entra

```mermaid
flowchart LR
    ADM([Administrador]) --> S["Sistema<br/>localhost:3000/login"]
    ALM([Almoxarife]) --> S
    ADM --> A["Admin do Django<br/>localhost:3000/admin/"]
    ALM -. recusado .-> A
```

- **Sistema** (`/login`): o dia a dia dos dois perfis. O menu mostra só o que o perfil pode usar, e a API confere a permissão de novo em cada chamada (RNF07).
- **Admin do Django** (`/admin/`): só o Administrador. É onde se cadastram usuários e se consultam os registros.

### Regras de acesso

| Regra | Como funciona |
|---|---|
| Bloqueio (RNF10) | 5 senhas erradas seguidas bloqueiam o e-mail por 15 minutos, no sistema e no admin |
| Registro de acessos (RN16) | Toda tentativa de login (certa, errada ou bloqueada) fica registrada; o Administrador consulta no admin |
| Senha forte (RNF14) | Senha nova com pelo menos 8 caracteres, letra maiúscula, letra minúscula, número e caractere especial |
| Duração da sessão | O acesso renova sozinho a cada 15 minutos; a sessão acaba 12 horas depois do login, no logout ou quando a senha é trocada |
| Usuário inativado | Perde o acesso na hora, mesmo com a sessão aberta |

### Criar outros usuários

- **Pelo admin:** entre como Administrador em http://localhost:3000/admin/ → **Usuários** → **Adicionar**, escolha o perfil e defina a senha inicial.
- **Pelo terminal** (cria um Administrador): `docker compose exec backend python manage.py createsuperuser`

## Arquitetura

### Visão geral

```mermaid
flowchart LR
    B([Navegador]) -->|"localhost:3000"| N

    subgraph NodeJS ["Node, fora do Docker"]
        N["Next.js<br/>telas"]
    end

    subgraph Docker ["Docker Compose"]
        D["Django + DRF<br/>API e admin<br/>localhost:8000"] --> P[("PostgreSQL")]
    end

    N -->|"/api, /admin, /static<br/>repassados"| D
```

O navegador só conversa com o Next, na porta 3000. Tudo que começa com `/api`, `/admin` ou `/static` o Next repassa ao Django (a regra fica em `frontend/next.config.ts`). Como tudo sai do mesmo endereço:

- os cookies do login são `httpOnly` (o JavaScript não consegue lê-los) e vão sozinhos em cada chamada;
- não é preciso configurar CORS.

O front roda fora do Docker porque, no Windows, o Next não recarrega o código de dentro de um container (recomendação da documentação do Next).

### Login e sessão

O login é próprio (e-mail e senha). O token JWT fica em cookie `httpOnly`, e toda chamada que altera dados leva também o token CSRF, que o front envia sozinho.

```mermaid
sequenceDiagram
    autonumber
    actor P as Pessoa
    participant F as Front (Next)
    participant A as API (Django)

    P->>F: e-mail e senha
    F->>A: POST /api/v1/auth/login/
    A->>A: confere bloqueio e senha, registra a tentativa
    A-->>F: dados do usuário + cookies access (15 min) e refresh (12 h)
    F->>A: GET /api/v1/categories/
    A-->>F: 200

    Note over F,A: 15 minutos depois, o access expira
    F->>A: GET /api/v1/categories/
    A-->>F: 401
    F->>A: POST /api/v1/auth/refresh/
    A-->>F: novo cookie access
    F->>A: repete o GET
    A-->>F: 200

    Note over F,A: se o refresh também falhar (12 h, logout, senha trocada), o front leva ao /login
```

Quem cuida disso no código:

| Parte | Arquivo |
|---|---|
| Endpoints `/auth/` (login, refresh, logout, me, password) | `backend/apps/users/api/v1/viewsets.py` |
| Leitura do token no cookie + exigência do CSRF | `backend/apps/users/authentication.py` |
| Bloqueio e registro de cada tentativa (vale para a API e o admin) | `backend/apps/users/backends.py` |
| Chamadas do front, renovação da sessão e ida ao login | `frontend/src/services/api.ts` |

### Backend

Um app Django por assunto, todos com o mesmo molde. Cada camada tem uma responsabilidade só:

```mermaid
flowchart LR
    R["router.py<br/>URL"] --> V["viewsets.py<br/>permissão por perfil"]
    V --> S["serializers.py<br/>formato dos campos"]
    V --> SV["services.py<br/>regra de negócio<br/>em transação"]
    V --> SE["selectors.py<br/>consultas e relatórios"]
    S --> M["models.py<br/>restrições do banco"]
    SV --> M
    SE --> M
    M --> DB[("PostgreSQL")]
```

| App | Responsabilidade |
|---|---|
| `core` | O que todo app usa: modelo base com auditoria, soft delete, formato único de erro, permissão por perfil, bases do admin |
| `users` | Usuários, perfis (Administrador e Almoxarife), login e bloqueio |
| `logs` | Registro de ações (RN15) e de acessos (RN16), consultados no admin |
| `materials` | Categorias (**o exemplo completo a copiar**) e materiais |
| `sectors` | Setores, o destino das saídas |
| `suppliers` | Fornecedores |
| `stock` | Movimentações, entradas, saídas e ajustes; o núcleo que calcula saldo e custo médio; relatórios |

Algumas garantias valem para todo o sistema, sem cada tela precisar lembrar delas:

- **Nada de cadastro é apagado** (RN05): excluir inativa, e dá para reativar. Os inativos somem das listas sozinhos.
- **Todo registro guarda quem criou, quem alterou e quando.**
- **Movimentação de estoque nunca é editada nem apagada** (RN03). Saldo e custo médio só mudam pelo núcleo do estoque, dentro de uma transação.
- **Todo erro da API tem o mesmo formato:** `{"message": "...", "fields": {"campo": ["..."]}}`.

As regras completas e o porquê de cada uma estão no [AGENTS.md](AGENTS.md).

### Frontend

Cada pasta tem uma responsabilidade, e cada camada só chama a da direita:

```mermaid
flowchart LR
    A["app/<br/>rotas"] --> F["features/<br/>telas"]
    F --> S["services/<br/>chamadas à API"]
    S --> T["types/api.ts<br/>gerado do OpenAPI"]
    A -.-> C["components/ e utils/<br/>usados por todos"]
    F -.-> C
```

| Pasta | Responsabilidade |
|---|---|
| `app/` | Rotas: cada pasta vira um endereço. `(app)/` agrupa as páginas logadas, com menu e checagem de sessão; `login/` fica fora |
| `features/` | As telas: estado, formulários, tabelas. Uma pasta por funcionalidade |
| `services/` | Tudo que fala com a API: o cliente `api()` e os hooks de cada recurso |
| `types/api.ts` | Tipos da API gerados pelo `npm run types`. Não se edita à mão |
| `components/` | Peças visuais reutilizáveis (`ui/` vem do shadcn) |
| `utils/` | Funções sem estado, como levar os erros da API para os campos do formulário |

**Os tipos da API são gerados, não escritos à mão.** O `npm run types` lê o OpenAPI do backend e gera o `types/api.ts` com o formato de tudo que a API recebe e devolve, a partir dos serializers. Quando um campo muda no backend, basta rodar o comando de novo, e o TypeScript aponta cada lugar do front que precisa acompanhar. A geração não é automática: rode o comando sempre que mudar a API. Se alguém esquecer, a CI acusa no pull request. Como cada coisa do backend vira tipo está no [AGENTS.md](AGENTS.md#tipos-da-api-typesapits).

Os nomes dos campos nas telas também vêm da própria API (o `verbose_name` de cada campo no Django), então são escritos uma vez só, no backend.

## Estrutura de pastas

```
almoxarifado/
├── backend/                  Django + DRF
│   ├── apps/                 um app por assunto (veja Arquitetura › Backend)
│   ├── config/
│   │   ├── settings/         base.py, development.py, production.py
│   │   └── router/           monta /api/v1/ juntando o router de cada app
│   ├── locale/               tradução do tema do admin
│   ├── postman/              coleção do Postman com os endpoints da API
│   ├── requirements/         base.txt, development.txt (+ testes), production.txt (+ gunicorn)
│   └── Dockerfile
├── frontend/                 Next.js + TypeScript
│   ├── e2e/                  testes end-to-end (Playwright)
│   └── src/                  app/, features/, services/, components/, types/, utils/
├── docs/                     documento de requisitos (PDF)
├── envs/                     variáveis de ambiente (só os .env.example vão para o Git)
│   ├── backend/
│   └── frontend/
├── .github/workflows/ci.yml  CI: testes, migrations, OpenAPI, tipos da API, lint, build e end-to-end
├── docker-compose.yml        banco e backend
├── package.json              só o atalho npm run dev:all
├── AGENTS.md                 convenções do projeto
└── README.md
```

## Comandos do dia a dia

Rode da raiz do projeto:

| Para quê | Comando |
|---|---|
| Subir tudo | `npm run dev:all` |
| Rodar os testes do backend | `docker compose exec backend pytest` |
| Rodar os testes end-to-end (backend no ar) | `npm --prefix frontend run e2e` |
| Criar migrations depois de mudar um model | `docker compose exec backend python manage.py makemigrations` |
| Atualizar os tipos do front depois de mudar a API (backend no ar) | `npm --prefix frontend run types` |
| Conferir o front como a CI confere | `npm --prefix frontend run lint` e depois `npm --prefix frontend run build` |
| Ver o log do backend | `docker compose logs -f backend` |
| Abrir o shell do Django | `docker compose exec backend python manage.py shell` |
| Parar banco e backend | `docker compose stop` |

## Testar a API no Postman

A coleção fica em [`backend/postman/almoxarifado.postman_collection.json`](backend/postman/almoxarifado.postman_collection.json), com todos os endpoints e um teste em cada requisição.

1. No Postman: **Import** → escolha o arquivo.
2. Com o backend no ar, rode **1. Autenticação › Entrar como Administrador** (ou Almoxarife).
3. Depois disso, qualquer requisição funciona. Os cookies da sessão vão sozinhos, e um script da coleção envia o cabeçalho `X-CSRFToken`, que o Django exige em toda requisição que altera dados.

Para conferir a API inteira de uma vez: botão direito na coleção → **Run collection**. As pastas já estão na ordem certa, e cada rodada cria uma categoria de teste. O endereço, os e-mails e a senha dos usuários de teste ficam na aba **Variables** da coleção. Todas começam com `almox` (`almoxBaseUrl`, `almoxPassword`…): no Postman, a variável de um ambiente (environment) selecionado tem prioridade sobre a da coleção, e um `password` de outro projeto trocaria a senha do login.

Ao criar um endpoint novo, acrescente-o na coleção e exporte o arquivo de novo (**Export** → Collection v2.1) por cima deste.

## Variáveis de ambiente

Ficam em `envs/`, fora das pastas do código. No desenvolvimento, copie cada `.env.example` para `.env.local`. Nenhum `.env.local` ou `.env.production` vai para o Git; variável nova entra também no `.env.example`.

**Backend** (`envs/backend/`):

| Variável | Para quê |
|---|---|
| `DJANGO_SETTINGS_MODULE` | `config.settings.development` ou `config.settings.production` |
| `DJANGO_SECRET_KEY` | Chave secreta do Django. Em produção, uma chave longa e aleatória |
| `DJANGO_ALLOWED_HOSTS` | Endereços que o Django aceita, separados por vírgula |
| `CSRF_TRUSTED_ORIGINS` | Endereço do front, de onde vêm os formulários |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT` | Conexão com o banco |

**Frontend** (`envs/frontend/`):

| Variável | Para quê |
|---|---|
| `BACKEND_URL` | Para onde o Next repassa `/api` e `/admin`. No desenvolvimento, `http://localhost:8000` |

## Fluxo de trabalho no Git

```mermaid
gitGraph
    commit id: "main"
    branch dev
    commit id: "dev"
    branch feature/RF06-fornecedores-api
    commit id: "feat: API"
    commit id: "test: regras"
    checkout dev
    merge feature/RF06-fornecedores-api id: "PR da API"
    branch feature/RF06-fornecedores-tela
    commit id: "feat: tela"
    commit id: "test: end-to-end"
    checkout dev
    merge feature/RF06-fornecedores-tela id: "PR da tela"
    checkout main
    merge dev id: "épico validado"
```

1. Cada requisito tem dois cartões no Trello, um por parte, e cada cartão tem a sua branch, criada a partir da `dev`: `feature/RF06-fornecedores-api` (Back) e `feature/RF06-fornecedores-tela` (Front). Quem faz a parte escreve os testes dela na mesma branch: os unitários (pytest) na API, o end-to-end (Playwright) na tela.
2. Faça commits no padrão [Conventional Commits](https://www.conventionalcommits.org/pt-br/): `feat(fornecedores): validar CNPJ`.
3. Abra o pull request para a `dev`. A CI roda sozinha:
   - **backend:** migrations esquecidas, OpenAPI sem avisos e `pytest`;
   - **frontend:** `src/types/api.ts` igual ao que o backend gera, `lint` e `build`, que também confere os tipos;
   - **e2e:** sobe o banco, o backend e o front e roda os testes end-to-end no Chromium.
4. Com a CI verde, faça o merge e mova o seu cartão para Done. O PR da API entra antes do da tela; o requisito está pronto quando o cartão da tela chega em Done. A `dev` vai para a `main` quando o épico é validado.

A `main` e a `dev` são protegidas no GitHub: só recebem código por pull request com a CI passando.

## Problemas comuns

| Sintoma | Causa e solução |
|---|---|
| `npm error enoent Could not read package.json` | O comando foi rodado numa pasta sem `package.json`. `npm run dev:all` funciona de qualquer pasta do projeto; os outros comandos npm, dentro de `frontend/` ou com `npm --prefix frontend` na raiz |
| `Bind for 0.0.0.0:8000 failed: port is already allocated` | Outro programa está usando a porta 8000. Pare-o, ou pare este projeto antes de subir o outro |
| O backend não sobe e o log diz `failed to resolve host 'db'` | O container ficou num estado ruim (costuma acontecer depois de um erro de porta). Recrie: `docker compose up -d --force-recreate backend` |
| "Muitas tentativas com senha errada" | O bloqueio de 15 minutos da RNF10. Espere ou use o outro usuário de teste |
| O front subiu na porta 3001, e salvar ou entrar no admin dá erro 403 | Já havia outro front na 3000, e o backend só aceita formulários vindos da 3000 (`CSRF_TRUSTED_ORIGINS`). Feche o outro e suba de novo |
| `&&` dá erro no terminal | O Windows PowerShell 5.1 não aceita `&&`. Rode um comando por linha |
| Banco vazio depois de renomear a pasta do projeto | O Docker usa o nome da pasta para achar o banco. Volte o nome, ou rode de novo o `loaddata dev` |

## Produção

A hospedagem ainda não foi definida. O que já está pronto:

- `backend/config/settings/production.py` (sem modo de depuração, cookies só em HTTPS) e a imagem Docker do backend (`backend/Dockerfile`, com gunicorn e os arquivos do admin servidos pelo WhiteNoise);
- o front de produção, gerado com `npm run build` e executado com `npm start`;
- os arquivos `envs/*/.env.production`, criados no servidor com os valores reais e nunca enviados ao Git.

HTTPS (RNF09) e backup são configurados na hospedagem.

## Equipe

Projeto desenvolvido por estudantes durante o estágio, com o objetivo de modernizar o controle de estoque do almoxarifado central.

| Integrante | Responsabilidade |
|---|---|
| João Gabriel Ferreira Ramos Arruda | Frontend e interface |
| Luiz Otavio Gomes Da Silva |  Back-end |
| Déborah Maria Cunha Alves  |  Back-end |
| Deyvison Manuel Paulino da Silva  |  Front-end |
| Jorge Miguel Marques Pereira da Silva| Back-end|

## Treinamento de Git

Esta seção foi criada para praticar o fluxo de trabalho com branches, commits e Pull Requests no GitHub.
