# Despliegue en la nube

La aplicación se despliega como **un solo servicio**: la API Express sirve también el frontend compilado (`SERVE_FRONTEND=true`). Necesita una base de datos PostgreSQL.

## Opción A: Render (recomendada, plan gratuito)

1. Sube el proyecto a GitHub (repositorio `kita-02/tupa-unsaac`). El dueño del repositorio, o quien tenga permiso de administrador, hace los pasos 2 a 4.
2. Entra a <https://dashboard.render.com> con la cuenta de GitHub y elige **New › Blueprint**.
3. Elige el repositorio. Render lee `render.yaml` y crea dos cosas:
   - **tupa-db**: PostgreSQL.
   - **tupa-unsaac**: el servicio web, que compila con `npm ci --omit=optional && npm run build` y arranca con `npm run setup && npm start`.
4. Cuando te pida `FRONTEND_URL`, escribe la URL que Render asigna, por ejemplo `https://tupa-unsaac.onrender.com`. Esa dirección se usa en el código QR del documento.
5. Espera a que el despliegue termine y abre la URL. En el primer arranque, `npm run setup` crea las tablas y carga los datos de ejemplo. En los arranques siguientes no toca nada.

`JWT_SECRET` y `SEAL_SECRET` se generan solas. Cada push a `main` vuelve a desplegar.

**Limitaciones del plan gratuito**

- El servicio se apaga si no recibe visitas. La primera visita después tarda unos 30 a 50 segundos.
- Los archivos subidos se guardan en el disco del servicio, que se borra en cada despliegue. Para la demostración basta; en producción real se usaría un almacenamiento como S3.
- La base de datos gratuita de Render vence a los 30 días. Se puede crear otra o usar Neon.

## Opción B: Neon (base de datos) + Render (servicio)

1. Crea una base de datos en <https://neon.tech> y copia la *connection string*.
2. En Render, crea un **Web Service** desde el repositorio con:
   - Build: `npm ci --omit=optional && npm run build`
   - Start: `npm run setup && npm start`
   - Variables:
     - `NODE_ENV=production`
     - `SERVE_FRONTEND=true`
     - `DATABASE_URL=<la de Neon>`
     - `DATABASE_SSL=true`
     - `JWT_SECRET` y `SEAL_SECRET` con valores largos al azar
     - `FRONTEND_URL=<url del servicio>`

## Opción C: cualquier servidor con Docker

```bash
docker compose up --build -d
```

Levanta PostgreSQL 17 y la aplicación en el puerto 4000. Antes de exponerla a internet, cambia `JWT_SECRET` y `SEAL_SECRET` en `docker-compose.yml`.

## Correo y WhatsApp reales (opcional)

- **Correo:** `MAIL_MODE=smtp` más los datos SMTP. Con Gmail se necesita una *contraseña de aplicación*.
- **WhatsApp:** `WHATSAPP_TOKEN` y `WHATSAPP_PHONE_NUMBER_ID` de la WhatsApp Cloud API de Meta. Para enviar a usuarios que no escribieron primero hace falta una plantilla aprobada (`WHATSAPP_TEMPLATE`).

Sin estos datos, los avisos se registran como «simulados» y aparecen en el log del servicio.

## Comprobación después de desplegar

- `GET /api/health` debe responder `{"status":"ok","database":"ok"}`.
- Ingresa con `admin@tupa.test` / `Admin1234`. **Cambia esa contraseña** en Mantenimiento › Usuarios si la URL será pública.
