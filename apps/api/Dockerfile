# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# Secret facultatif « ca » : autorité de certification d'un proxy d'entreprise.
RUN --mount=type=secret,id=ca,required=false [ -f /run/secrets/ca ] && export NODE_EXTRA_CA_CERTS=/run/secrets/ca; npm ci -w apps/api --no-audit --no-fund

FROM deps AS build
COPY apps/api apps/api
RUN npm run build -w apps/api && npm prune --omit=dev -w apps/api --no-audit --no-fund --offline

# Même image pour l'API, le worker, les migrations et l'initialisation.
FROM node:22-alpine
ENV NODE_ENV=production UPLOAD_DIR=/data/uploads
WORKDIR /app/apps/api
COPY --from=build /app/node_modules /app/node_modules
# npm range ici les versions propres à ce paquet (sharp).
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/package.json ./
COPY --from=build /app/apps/api/dist ./dist
RUN mkdir -p /data/uploads && chown -R node:node /data
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
