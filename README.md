# Plataforma Web para la Optimización de la Gestión del TUPA de la UNSAAC

Proyecto semestral de **Desarrollo de Software I (2026-II)**.

El sistema tiene tres tipos de usuario:

- **Estudiantes:** presentan trámites del TUPA, pagan el derecho, adjuntan sus documentos y siguen su expediente oficina por oficina.
- **Oficinas:** atienden los expedientes desde una bandeja ordenada por urgencia.
- **Administración:** mantiene el catálogo y revisa reportes de gestión.

**Integrantes:**

| Nombre | Código |
|---|---|
| Marcus Geuseppe Meza Zamalloa | 184206 |
| Orlando Clemente Lopez | 215940 |
| Emmi Daniela Huaman Tairo | 220650 |

**Docente:** Mtro. Luis Álvaro Monzón Condori

---

## Probar en local (3 comandos)

Necesitas **Node.js 22.9 o superior** y npm. En Arch: `sudo pacman -S nodejs npm`. No hace falta instalar PostgreSQL: el proyecto trae uno local que se descarga solo.

```bash
npm install        # instala backend, frontend y el PostgreSQL local
npm run setup      # crea la base de datos, las tablas y los datos de ejemplo
npm run dev        # levanta la API (puerto 4000) y la web (puerto 5173)
```

Abre **http://localhost:5173**.

### Cuentas de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| Estudiante | `lucia@tupa.test` | `Estudiante123` |
| Oficina (Trámite Documentario) | `tramite@tupa.test` | `Oficina123` |
| Administración | `admin@tupa.test` | `Admin1234` |

Otras cuentas:

- **Oficinas** (contraseña `Oficina123`): `academicos@`, `computo@`, `escuela.informatica@`, `facultad.fieeim@`, `secretaria@` y `posgrado@tupa.test`.
- **Estudiantes** (contraseña `Estudiante123`): `diego@`, `valeria@`, `renzo@`, `milagros@` y `jhon@tupa.test`.

En la pantalla de ingreso hay botones que llenan las cuentas de prueba.

### Recorrido sugerido para la demostración

1. **Estudiante** (`lucia@tupa.test`):
   1. Entra a Catálogo y busca «sertificado» (con error de tipeo).
   2. Solicita el *Certificado de estudios*.
   3. Adjunta una foto o un PDF.
   4. En el paso de pago, abre la **pasarela de pago simulada**, paga y copia el número de operación.
   5. Escribe ese número en «Ya pagué».
2. **Oficina** (`tramite@tupa.test`): en Bandeja, abre el expediente y elige «Derivar a Servicios Académicos».
3. **Oficina** (`academicos@tupa.test`): pulsa Recibir y luego Observar, eligiendo una observación frecuente.
4. **Estudiante:** la observación aparece en Mis trámites. Reemplaza el documento y envía la corrección.
5. **Oficina** (`academicos@`): pulsa Aprobar y luego Emitir documento.
6. **Estudiante:** descarga el PDF con su código QR y abre «Ver la verificación pública».
7. **Administración:**
   - Reportes con gráficos y exportación a CSV.
   - Mantenimiento de procedimientos (con requisitos y ruta), oficinas, usuarios y feriados.

Los correos y los mensajes de WhatsApp **se muestran en la terminal** donde corre `npm run dev`, así que se ven sin configurar nada. Para enviarlos de verdad, revisa `.env.example`.

### Comandos útiles

| Comando | Qué hace |
|---|---|
| `npm run dev` | API y web en modo desarrollo |
| `npm run dev:red` | Igual, pero abre la web a otras computadoras de la red (o a un túnel como `cloudflared tunnel --url http://localhost:5173`) |
| `npm test` | 36 pruebas unitarias y de integración, sobre una base de datos aparte (`tupa_test`) |
| `npm run db:reset` | Borra los datos y vuelve a cargar los de ejemplo |
| `npm run build` | Compila el frontend en `frontend/dist` |

> Ejecuta los comandos con tu usuario normal, **no con `sudo` ni como root**: el PostgreSQL incluido no arranca como root.
> Si el puerto 5544 está ocupado, crea un `.env` con `EMBEDDED_DB_PORT=5545`.
> Para usar tu propio PostgreSQL, define `DATABASE_URL` en `.env` (ver `.env.example`) o levanta uno con `docker compose up db`.

---

## Arquitectura

```
tupa-unsaac/
├── backend/            API REST · Node 22 + Express 5 + PostgreSQL
│   ├── src/core/       teoría de computación aplicada (módulos puros, con pruebas)
│   ├── src/routes/     auth, procedimientos, expedientes, oficina, admin, reportes, verificación
│   ├── src/services/   lógica de negocio, avisos, PDF con QR
│   ├── db/             schema.sql (15 tablas) y seed.js (datos de ejemplo)
│   └── test/           pruebas con Vitest + Supertest
├── frontend/           SPA · React 19 + Vite + Tailwind CSS 4
│   └── src/pages/      pantallas públicas, del estudiante, de la oficina y de administración
├── render.yaml         despliegue en la nube (Render)
├── Dockerfile, docker-compose.yml
└── .github/workflows/  integración continua (pruebas en cada push y PR)
```

### Teoría de computación aplicada (`backend/src/core`)

| Módulo | Concepto | Dónde se usa |
|---|---|---|
| `automata.js` | **Autómata finito determinista** (Q, Σ, δ, q₀, F) de los estados del expediente | Toda acción se valida con δ; una transición inválida responde 409 |
| `routeGraph.js` | **Grafo dirigido** con BFS (alcanzabilidad) y DFS (detección de ciclos) | Ruta de oficinas de cada procedimiento; el mantenimiento rechaza rutas inválidas |
| `priorityQueue.js` | **Montículo binario mínimo**, O(log n) | Bandeja de la oficina ordenada por vencimiento |
| `fuzzySearch.js` | **Distancia de Levenshtein** con programación dinámica | Búsqueda del catálogo tolerante a errores de tipeo |
| `businessDays.js` | Aritmética de calendario en días hábiles | Plazo legal, pausa por observación y semáforo |
| `integrity.js` | **SHA-256 + HMAC-SHA256**, con comparación en tiempo constante | Sello de integridad y verificación del documento por QR |

### Seguridad

- Contraseñas con bcrypt.
- JWT con vencimiento de 8 horas.
- Control de acceso por rol en cada ruta.
- Validación con zod.
- Límite de intentos de ingreso.
- Cabeceras de seguridad con helmet.
- Archivos validados por su contenido real (*magic bytes*) y con un máximo de 5 MB.
- En producción, `JWT_SECRET` y `SEAL_SECRET` son obligatorias.

> El sello del QR prueba **integridad**: que los datos no se alteraron desde la emisión. **No** es una firma digital acreditada según la ley peruana.

---

## Despliegue en la nube

Ver [DEPLOY.md](DEPLOY.md). En resumen: en Render elige *New › Blueprint* y el repositorio; se crea solo a partir de `render.yaml` (servicio web y PostgreSQL).

## Trabajo colaborativo con GitHub

Ver [CONTRIBUTING.md](CONTRIBUTING.md): ramas `main`, `develop` y `feature/*`, *pull requests* con revisión, e integración continua en cada PR.
