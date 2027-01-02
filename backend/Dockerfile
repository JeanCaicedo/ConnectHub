# Imagen del API. La usa la demo pública en Render (ver render.yaml en la raíz).
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json ./
COPY ConnectHub.API/ConnectHub.API.csproj ConnectHub.API/
RUN dotnet restore ConnectHub.API/ConnectHub.API.csproj -r linux-x64 -p:PublishReadyToRun=true
COPY ConnectHub.API/ ConnectHub.API/
# ReadyToRun deja el código ya compilado: con 0,1 CPU el arranque baja de forma notable.
RUN dotnet publish ConnectHub.API/ConnectHub.API.csproj -c Release -o /app --no-restore \
    -r linux-x64 --self-contained false -p:PublishReadyToRun=true

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build --chown=app /app .
USER app
# Render indica el puerto en PORT.
CMD ["sh", "-c", "ASPNETCORE_HTTP_PORTS=${PORT:-8080} exec dotnet ConnectHub.API.dll"]
