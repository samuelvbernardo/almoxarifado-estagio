# Almoxarifado

Sistema web do almoxarifado central: cadastros, entradas, requisições dos setores, atendimento e saldo.

- Requisitos do MVP: [documento de requisitos](https://claude.ai/code/artifact/a4765610-85a8-4d34-bc4a-841c9b19b269)
- Convenções do projeto (leia antes do primeiro cartão): [AGENTS.md](AGENTS.md)

## Rodar

Precisa de Docker e Node 22.

```bash
cp .env.example .env
docker compose up -d                                          # banco + backend em http://localhost:8001
docker compose exec backend python manage.py loaddata dev     # usuários de teste (só na primeira vez)
cd frontend && npm install && npm run dev                     # front em http://localhost:3000
```

Abra http://localhost:3000. Usuários de teste (senha `senha-dev-123`):

| E-mail | Perfil |
|---|---|
| admin@dev.local | Administrador |
| almoxarife@dev.local | Almoxarife |
| gestor@dev.local | Gestor de setor |
| solicitante@dev.local | Solicitante |

Documentação da API (Swagger): http://localhost:3000/api/docs/

## Comandos do dia a dia

```bash
docker compose exec backend pytest                              # testes do backend
docker compose exec backend python manage.py makemigrations     # depois de mudar um model
cd frontend && npm run types                                    # depois de mudar a API (backend no ar)
cd frontend && npm run lint && npm run build                    # o mesmo que a CI roda
```

Produção ainda não está configurada: HTTPS (RNF11), servidor e backup entram quando a hospedagem for definida.
