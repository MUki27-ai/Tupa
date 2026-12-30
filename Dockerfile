# Imagen única: compila el frontend y lo sirve desde la API.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
# --ignore-scripts evita postinstall de opcionales (embedded-postgres); se mantienen opcionales para el binding nativo de rolldown/vite.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production SERVE_FRONTEND=true PORT=4000
COPY --from=build /app /app
RUN npm prune --omit=dev --omit=optional
EXPOSE 4000
CMD ["sh", "-c", "npm run setup && npm start"]
