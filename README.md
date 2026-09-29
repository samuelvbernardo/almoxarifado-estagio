# Almoxarifado

Sistema web de controle de estoque do almoxarifado central: cadastros, entradas, saídas para os setores, ajustes, saldo e relatórios.

- Requisitos do MVP: [documento de requisitos](https://claude.ai/code/artifact/a4765610-85a8-4d34-bc4a-841c9b19b269)
- Convenções do projeto (leia antes do primeiro cartão): [AGENTS.md](AGENTS.md)

## Estrutura

```
almoxarifado/
├── envs/                 variáveis de ambiente (só os .env.example vão para o Git)
│   ├── backend/          .env.example → copie para .env.local
│   └── frontend/         .env.example → copie para .env.local
├── backend/              Django + DRF
│   ├── config/           settings/ (base, development, production), urls, router/ (versões da API), wsgi, asgi
│   ├── apps/             um app por domínio: core, users, sectors, materials, suppliers, stock
│   ├── requirements/     base.txt, development.txt, production.txt
│   └── Dockerfile
├── frontend/             Next.js + TypeScript
│   └── src/              app/, components/, features/, services/, types/, utils/
├── docker-compose.yml
└── package.json          só o atalho `npm run dev:all` (não rode `npm install` aqui)
```

## Rodar

Precisa de Docker e Node 22.

```bash
cp envs/backend/.env.example envs/backend/.env.local
cp envs/frontend/.env.example envs/frontend/.env.local
docker compose up -d                                          # banco + backend em http://localhost:8000
docker compose exec backend python manage.py loaddata dev     # usuários de teste (só na primeira vez)
cd frontend && npm install && npm run dev                     # front em http://localhost:3000
```

Depois da primeira vez, um comando sobe tudo, de qualquer pasta do projeto: `npm run dev:all` (banco e backend no Docker, front recarregando ao salvar). O `package.json` da raiz é só esse atalho: não rode `npm install` nela, porque as dependências do front ficam em `frontend/`.

O Docker é só do backend. O front roda fora dele porque, no Windows, o Next não recarrega o código de dentro de um container (recomendação da documentação do Next).

Abra http://localhost:3000. Usuários de teste (senha `senha-dev-123`):

| E-mail | Perfil |
|---|---|
| admin@dev.local | Administrador |
| almoxarife@dev.local | Almoxarife |

Documentação da API (Swagger): http://localhost:3000/api/docs/

Admin do Django: http://localhost:3000/admin/ (só o perfil Administrador; em teste, `admin@dev.local`)

## Comandos do dia a dia

```bash
npm run dev:all                                                 # sobe banco, backend e front (de qualquer pasta)
docker compose exec backend pytest                              # testes do backend
docker compose exec backend python manage.py makemigrations     # depois de mudar um model
cd frontend && npm run types                                    # depois de mudar a API (backend no ar)
cd frontend && npm run lint && npm run build                    # o mesmo que a CI roda
```

## Produção

A hospedagem ainda não foi definida. O que já está pronto:
- `config/settings/production.py` e a imagem Docker do backend (`backend/Dockerfile`, com gunicorn); o front de produção sai do `npm run build` e roda com `npm start`;
- `envs/*/.env.production`: são criados no servidor, com os valores reais, e nunca vão para o Git.

HTTPS (RNF09) e backup são configurados na hospedagem.
