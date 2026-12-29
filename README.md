# ConnectHub

ConnectHub es una mini red social full-stack construida con ASP.NET Core 8, Angular 18 y SQL Server. Cubre el flujo de una app social real: autenticación, posts con imágenes, likes, comentarios anidados, follows, feed personalizado, notificaciones en tiempo real, dashboard de estadísticas, hashtags y búsqueda.

**[Probar la demo](https://connecthub-jc.onrender.com)**: se entra con un clic y sin registrarse. La primera carga puede tardar cerca de un minuto. Más detalles en [Demo pública](#demo-pública).

![Feed con el panel de notificaciones en vivo](docs/feed.webp)

| Comentarios | Dashboard | Tema oscuro |
|---|---|---|
| ![Hilo de comentarios con respuestas](docs/comentarios.webp) | ![Dashboard de estadísticas](docs/dashboard.webp) | ![Feed en el tema oscuro](docs/tema-oscuro.webp) |

Las capturas usan datos de prueba: las personas y las publicaciones son inventadas.

## Demo pública

La demo está en [connecthub-jc.onrender.com](https://connecthub-jc.onrender.com), en el plan gratuito de Render. El servidor se duerme cuando nadie lo usa, así que la primera carga puede tardar cerca de un minuto; la página avisa y continúa sola.

Se entra con un botón, como Nora o como Tomás. Para ver las notificaciones en tiempo real, abre una ventana normal con una cuenta y otra de incógnito con la otra.

Es el mismo código, con el modo demo activado por la variable de entorno `Demo__Enabled=true`. Cambia lo siguiente:

- Usa SQLite en un archivo temporal en lugar de SQL Server, sin migraciones. Todas las personas y publicaciones son inventadas.
- Los datos vuelven al estado inicial cada vez que el servidor arranca y cada dos horas si sigue despierto.
- Las cuentas de prueba son compartidas: no hay registro, ni subida de imágenes, ni edición de la bio, y las publicaciones y los comentarios iniciales no se pueden borrar.
- Los textos tienen hasta 280 caracteres y no admiten enlaces. Hay límites de peticiones por dirección IP.

El servicio está descrito en [`render.yaml`](render.yaml). Para probar el API de la demo en tu equipo, con Docker:

```bash
docker build -t connecthub-demo backend
docker run --rm -p 8080:8080 -e Demo__Enabled=true -e Jwt__Key=una-clave-secreta-de-al-menos-32-caracteres connecthub-demo
# http://localhost:8080/api/posts
```

## Características

- Autenticación JWT (registro e inicio de sesión) con hashing de contraseñas mediante BCrypt.
- Posts con texto e imagen opcional, con borrado solo por el dueño.
- Likes con estado por usuario y contadores en vivo (UI optimista).
- Comentarios anidados (un nivel de respuesta) con contadores y borrado del hilo.
- Follows con perfiles públicos y conteo de seguidores y seguidos.
- Feed personalizado: timeline global o solo de las personas que sigues.
- Subida de imágenes (JPG, PNG o WebP de hasta 5 MB) para posts y avatares, además de bio editable. Quien no sube foto tiene un avatar dibujado a partir de su nombre de usuario.
- Notificaciones en tiempo real por SignalR para likes, comentarios y follows, con badge de no leídas, panel lateral y toast en vivo.
- Dashboard de estadísticas: posts por día, likes recibidos, crecimiento de seguidores, top posts y tasa de engagement, renderizados con gráficos.
- Hashtags parseados automáticamente del contenido de los posts, y búsqueda sobre posts, hashtags y usuarios.
- Paginación con infinite scroll en el feed.
- Tema claro y oscuro con persistencia.
- Interfaz adaptable de 320 px a pantallas anchas y manejable con el teclado.

## Stack tecnológico

| Capa | Tecnología |
|-------|------------|
| Frontend | Angular 18 (standalone components, signals, nuevo control flow), TypeScript, ng2-charts, @microsoft/signalr |
| Backend | ASP.NET Core Web API (.NET 8), Entity Framework Core 8 (Code First) |
| Base de datos | SQL Server (SQLite en la demo) |
| Auth | JWT Bearer, BCrypt |
| Tiempo real | SignalR |
| Tests | xUnit (backend), Jasmine/Karma (frontend) |
| CI/CD | GitHub Actions |

## Arquitectura

```
backend/ConnectHub.API/
  Controllers/   endpoints HTTP, consultas y reglas de cada recurso
  DTOs/          contratos de request y response (las entidades nunca se exponen)
  Models/        entidades EF Core
  Data/          ApplicationDbContext y configuración Fluent API
  Services/      lógica compartida (almacenamiento de archivos, notificaciones)
  Hubs/          hubs de SignalR
  Helpers/       utilidades (JWT, parseo de hashtags)
  Migrations/    migraciones de EF Core
  Demo/          modo demo: datos inventados, límites y restauración

frontend/connecthub-web/src/app/
  core/          singletons: services, guards, interceptors, models
  features/      áreas funcionales: auth, feed, profile, dashboard, search
  shared/        marco con la navegación, post card, notificaciones, avatar, iconos y fechas
```

Los controllers usan el `DbContext` directamente para consultar y guardar; por ejemplo, la creación de posts con sus hashtags y los comentarios están en `PostsController`. En `Services/` está lo que se comparte entre controllers: guardar imágenes y crear notificaciones. Cada respuesta se proyecta a un DTO para no devolver nunca entidades EF directamente. El frontend usa standalone components con signals para el estado local, y guards e interceptors funcionales.

## Modelo de datos

Users, Posts, Likes, Comments (auto-referencial para las respuestas), Follows (clave compuesta), Notifications, Hashtags y la tabla intermedia PostHashtags.

## Resumen del API

| Método | Ruta | Auth | Descripción |
|--------|-------|------|-------------|
| POST | `/api/auth/register` | no | Crea cuenta, devuelve JWT |
| POST | `/api/auth/login` | no | Inicia sesión, devuelve JWT |
| GET | `/api/posts` | no | Feed global paginado |
| GET | `/api/posts/feed` | sí | Posts de las personas que sigues |
| POST | `/api/posts` | sí | Crea un post |
| DELETE | `/api/posts/{id}` | sí | Borra un post propio |
| POST | `/api/posts/upload-image` | sí | Sube una imagen de post |
| POST/DELETE | `/api/posts/{id}/like` | sí | Alterna el like |
| GET/POST | `/api/posts/{id}/comments` | mixto | Lista o agrega comentarios |
| DELETE | `/api/comments/{id}` | sí | Borra un comentario propio |
| GET | `/api/users/{id}` | no | Perfil público |
| POST/DELETE | `/api/users/{id}/follow` | sí | Sigue o deja de seguir |
| POST | `/api/users/me/avatar` | sí | Sube el avatar |
| PUT | `/api/users/me` | sí | Actualiza la bio |
| GET | `/api/notifications` | sí | Mis notificaciones |
| GET | `/api/me/stats/*` | sí | Estadísticas del dashboard |
| GET | `/api/search?q=` | no | Busca posts y usuarios |

La autenticación usa `Authorization: Bearer <jwt>`. El hub de SignalR se sirve en `/hubs/notifications`.

## Puesta en marcha

Requisitos previos: SDK de .NET 8 (8.0.422 o posterior), la herramienta `dotnet-ef`, Node.js 20+ y SQL Server (Express sirve). Ver [SETUP.md](./SETUP.md) para la guía detallada, incluida la cadena de conexión.

```bash
# Backend
cd backend/ConnectHub.API

# Solo la primera vez
dotnet tool install --global dotnet-ef --version "8.*"
dotnet dev-certs https --trust
dotnet user-secrets set "Jwt:Key" "una-clave-secreta-de-al-menos-32-caracteres"
dotnet ef database update

# El perfil https es el que abre el puerto que usa el frontend
dotnet run --launch-profile https
# API en https://localhost:7088  (Swagger en /swagger)

# Frontend (nueva terminal)
cd frontend/connecthub-web
npm ci
npm start
# App en http://localhost:4200
```

## Tests

```bash
# Backend
dotnet test backend/ConnectHub.Tests/ConnectHub.Tests.csproj

# Frontend (necesita Chrome)
cd frontend/connecthub-web
npm test -- --watch=false --browsers=ChromeHeadless
```

Las pruebas del backend usan SQLite en memoria, así que no necesitan SQL Server.

## Integración continua y despliegue

`.github/workflows/ci.yml` compila y prueba el backend y el frontend en cada push y pull request a `main`.

La demo se publica en Render con cada cambio en `main`. La versión completa, con SQL Server, no está desplegada: `.github/workflows/deploy.yml` está preparado para llevar el API a Azure App Service y la web a Azure Static Web Apps, pero **no se ha probado**. Se ejecuta manualmente y antes hay que:

- Crear los secretos `AZURE_WEBAPP_PUBLISH_PROFILE` y `AZURE_STATIC_WEB_APPS_API_TOKEN`, y poner el nombre real del App Service en el workflow.
- Definir en el App Service las variables `Jwt__Key`, `ConnectionStrings__DefaultConnection` y `Cors__AllowedOrigins__0` (la dirección de la web).
- Cambiar `apiHost` en `frontend/connecthub-web/src/environments/environment.ts` por la dirección del API.
- Aplicar las migraciones a la base de datos de producción.
- Decidir dónde guardar las imágenes subidas: hoy van a `wwwroot/uploads`, dentro de la propia aplicación.
- Configurar `navigationFallback` en Azure Static Web Apps, para que recargar una ruta como `/feed` no dé 404.

## Licencia

[MIT](LICENSE). La tipografía [Gabarito](https://github.com/naipefoundry/gabarito) se distribuye con el proyecto bajo la [SIL Open Font License](frontend/connecthub-web/public/fonts/OFL.txt).
