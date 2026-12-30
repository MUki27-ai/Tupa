# Imagen única: compila el frontend y lo sirve desde la API.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --omit=optional
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production SERVE_FRONTEND=true PORT=4000
COPY --from=build /app /app
RUN npm prune --omit=dev --omit=optional
EXPOSE 4000
CMD ["sh", "-c", "npm run setup && npm start"]
