# Flujo de trabajo del equipo

## Ramas

| Rama | Para qué |
|---|---|
| `main` | Versión estable y desplegada. Solo recibe cambios por *pull request* desde `develop`. |
| `develop` | Integración de lo que se va terminando en el sprint. |
| `feature/<tema>` | Una funcionalidad o historia de usuario (ej. `feature/bandeja-oficina`). |
| `fix/<tema>` | Corrección de un error. |

## Pasos para cada cambio

```bash
git checkout develop && git pull
git checkout -b feature/seguimiento-expediente
# … cambios …
npm test
git add . && git commit -m "feat(expediente): ruta de sellos por oficina"
git push -u origin feature/seguimiento-expediente
```

Después abre un **pull request hacia `develop`**, llena la plantilla y pide la revisión de otro integrante. La integración continua (GitHub Actions) ejecuta las pruebas y compila el frontend. Solo se fusiona si todo sale en verde y alguien más lo aprobó.

## Mensajes de commit

Usamos *Conventional Commits*:

| Tipo | Para qué |
|---|---|
| `feat:` | Algo nuevo |
| `fix:` | Corrección |
| `test:` | Pruebas |
| `docs:` | Documentación |
| `refactor:` | Reorganizar código sin cambiar lo que hace |
| `chore:` | Configuración |

## Reparto sugerido por módulo

| Módulo | Carpeta |
|---|---|
| Backend: autómata, rutas y servicios | `backend/src` |
| Frontend: pantallas del estudiante y de la oficina | `frontend/src/pages` |
| Mantenimiento, reportes y pruebas | `Admin.jsx`, `Reports.jsx`, `backend/test` |
