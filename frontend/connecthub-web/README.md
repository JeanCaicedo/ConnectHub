# ConnectHub: frontend

Cliente web de ConnectHub, hecho con Angular 18. La descripción del proyecto está en el [README principal](../../README.md) y la instalación completa, con el backend y la base de datos, en [SETUP.md](../../SETUP.md).

```bash
npm ci
npm start        # http://localhost:4200, necesita el API en https://localhost:7088
npm run build    # genera dist/connecthub-web
npm test         # pruebas con Karma y Jasmine, necesita Chrome
```

La dirección del API está en `src/environments/environment.development.ts` (la usa `npm start`) y en `src/environments/environment.ts` (la usa `npm run build`). La demo pública se compila con `npm run build -- --configuration production,demo` y usa `src/environments/environment.demo.ts`.
