# SETUP: ejecutar ConnectHub en tu equipo

Guía para poner en marcha este proyecto después de clonarlo. El código y las migraciones ya están en el repositorio: solo hay que configurar la base de datos y una clave.

---

## 1. Requisitos

| Herramienta | Versión | Para comprobarla |
|---|---|---|
| SDK de .NET | 10.0.100 o posterior de la serie 10.0 (lo fija `backend/global.json`) | `dotnet --list-sdks` |
| Node.js | 20 o superior | `node --version` |
| SQL Server | Express o LocalDB sirven | |

**SQL Server Express:** se descarga gratis desde https://www.microsoft.com/sql-server/sql-server-downloads. SSMS (SQL Server Management Studio) es opcional y sirve para ver las tablas.

Instala también la herramienta de Entity Framework, una sola vez por equipo:

```bash
dotnet tool install --global dotnet-ef --version "10.*"
```

No hace falta instalar Angular CLI de forma global: viene con las dependencias del frontend.

---

## 2. Clonar

```bash
git clone https://github.com/JeanCaicedo/ConnectHub.git
cd ConnectHub
```

---

## 3. Backend

Todos los comandos de esta sección se ejecutan desde `backend/ConnectHub.API`:

```bash
cd backend/ConnectHub.API
```

### a. Cadena de conexión

`appsettings.json` apunta a SQL Server Express (`.\SQLEXPRESS`) con autenticación de Windows. Si es lo que tienes, pasa al siguiente punto.

Si usas otro servidor, guarda tu cadena con User Secrets. Así no modificas un archivo que está en git:

```bash
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "TU_CADENA"
```

| Tipo de SQL Server | Cadena |
|---|---|
| LocalDB | `Server=(localdb)\MSSQLLocalDB;Database=ConnectHubDb;Trusted_Connection=True` |
| Con usuario y contraseña | `Server=localhost;Database=ConnectHubDb;User Id=TU_USUARIO;Password=TU_CONTRASEÑA;TrustServerCertificate=True` |

### b. Clave JWT

La clave con la que se firman los tokens **no** está en `appsettings.json`, porque ese archivo se sube a git. En desarrollo se guarda con User Secrets:

```bash
dotnet user-secrets set "Jwt:Key" "una-clave-secreta-de-al-menos-32-caracteres"
```

Los secretos quedan en tu perfil de usuario (en Windows, `%APPDATA%\Microsoft\UserSecrets\`) y .NET los carga cuando el entorno es Development. En producción la clave se pasa por la variable de entorno `Jwt__Key`. Sin este paso la aplicación no arranca, y el error indica el comando que falta.

### c. Crear la base de datos

```bash
dotnet ef database update
```

Aplica las migraciones que ya están en `Migrations/` y crea `ConnectHubDb` con sus ocho tablas (Users, Posts, Likes, Comments, Follows, Notifications, Hashtags y PostHashtags). No hay que ejecutar `migrations add`.

### d. Certificado de desarrollo

El frontend llama al API por HTTPS, así que el navegador tiene que confiar en el certificado local. Solo la primera vez:

```bash
dotnet dev-certs https --trust
```

### e. Arrancar

```bash
dotnet run --launch-profile https
```

El API queda en `https://localhost:7088` y Swagger en `https://localhost:7088/swagger`. Un `dotnet run` sin el perfil solo abre `http://localhost:5224`, y el frontend no se conecta.

Para probarlo en Swagger:

1. POST `/api/auth/register` devuelve un token.
2. Pulsa **Authorize**, arriba a la derecha, y escribe `Bearer <token>`.
3. POST `/api/posts` con `{"content": "Mi primer post"}`.
4. GET `/api/posts` para verlo en la lista.

---

## 4. Frontend

En otra terminal, desde la raíz del repositorio:

```bash
cd frontend/connecthub-web
npm ci
npm start
```

Abre `http://localhost:4200`:

1. Te lleva a `/login`, porque el feed necesita sesión.
2. Pulsa "Regístrate" y crea una cuenta.
3. Escribe un post y publícalo.
4. Para ver las notificaciones en vivo, abre una ventana de incógnito, crea otra cuenta y dale me gusta a ese post.

Si cambias el puerto del API, cambia también `apiHost` en `src/environments/environment.development.ts`.

---

## 5. Pruebas

No necesitan SQL Server ni que el API esté en marcha. Desde la raíz del repositorio:

```bash
dotnet test backend/ConnectHub.Tests/ConnectHub.Tests.csproj

cd frontend/connecthub-web
npm test -- --watch=false --browsers=ChromeHeadless
```

Las del frontend usan Chrome. Si tienes otro navegador basado en Chromium, indica la ruta de su ejecutable en la variable de entorno `CHROME_BIN`.

---

## Problemas comunes

**"Cannot open server" al hacer `database update`**
→ Cadena de conexión mal. Verifica el nombre exacto del servidor en SSMS (esquina superior izquierda al conectar).

**"A network-related or instance-specific error"**
→ El servicio "SQL Server (SQLEXPRESS)" no está corriendo. Abre Services.msc en Windows e inícialo.

**Error de CORS en el navegador**
→ El puerto del frontend no está en `Cors:AllowedOrigins`, en `appsettings.json`. Si `npm start` usa un puerto distinto de `4200`, añádelo ahí.

**401 Unauthorized aunque mandes el token**
→ Verifica en DevTools → Network que el header se llame exactamente `Authorization` y empiece con `Bearer ` (con espacio). Los tokens duran 7 días; cuando vencen, la aplicación vuelve al login.

**"No project was found" al correr `dotnet ef`**
→ Estás en la carpeta incorrecta. `cd` al directorio que contiene `ConnectHub.API.csproj`.

**"A compatible .NET SDK was not found"**
→ Tu SDK no cumple lo que pide `backend/global.json`. Instala la última versión 10.0.x desde https://dotnet.microsoft.com/download/dotnet/10.0.

**El frontend no llama al backend**
→ Comprueba que arrancaste el API con `--launch-profile https` y que `apiHost` en `src/environments/environment.development.ts` coincide con la dirección que muestra la consola. Si el navegador rechaza el certificado, ejecuta `dotnet dev-certs https --trust` y reinícialo.

**"Jwt:Key no configurado" al arrancar el backend**
→ Falta el paso de User Secrets: `dotnet user-secrets set "Jwt:Key" "<clave de 32+ caracteres>"` desde `backend/ConnectHub.API/`.
