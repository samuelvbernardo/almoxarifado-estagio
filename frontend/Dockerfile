# Imagem de produção. No desenvolvimento, rode `npm run dev` fora do Docker (recomendação do Next para Windows).
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Os rewrites de /api são gravados no build, então o endereço do backend entra aqui.
ARG BACKEND_URL
ENV BACKEND_URL=${BACKEND_URL}
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
