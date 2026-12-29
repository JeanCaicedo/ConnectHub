using System.Data.Common;
using System.Threading.RateLimiting;
using ConnectHub.API.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace ConnectHub.API.Demo;

// Modo demo: la versión pública y gratuita que cualquiera puede probar. Se activa con la
// variable de entorno Demo__Enabled=true; sin ella nada de esta carpeta se ejecuta.
// Cambia SQL Server por un SQLite temporal con datos inventados y añade límites de uso.
public static class DemoMode
{
    private const long MaxBodyBytes = 16 * 1024;
    private static readonly TimeSpan ResetEvery = TimeSpan.FromHours(2);

    public static void AddDemoMode(this WebApplicationBuilder builder)
    {
        var dbPath = Path.Combine(Path.GetTempPath(), "connecthub-demo.db");
        builder.Services.AddDbContext<ApplicationDbContext>(options => options
            .UseSqlite($"Data Source={dbPath}")
            .AddInterceptors(new CaseInsensitiveSearch()));

        // Sembrar escribe cientos de consultas: registrarlas alarga el arranque.
        builder.Logging.AddFilter("Microsoft.EntityFrameworkCore.Database.Command", LogLevel.Warning);

        builder.Services.AddSingleton<DemoSeed>();
        builder.Services.AddHostedService<DemoReset>();
        builder.Services.Configure<MvcOptions>(options => options.Filters.Add<DemoFilter>());
        builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = MaxBodyBytes);

        builder.Services.AddRateLimiter(options =>
        {
            options.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                // Cualquier escritura, inicio de sesión incluido.
                Limit(40, TimeSpan.FromMinutes(1), ctx => IsWrite(ctx) ? ClientIp(ctx) : null),
                // Publicaciones y comentarios: por persona y entre todos, para que nadie tape el feed.
                Limit(10, TimeSpan.FromMinutes(10), ctx => IsText(ctx) ? ClientIp(ctx) : null),
                Limit(60, TimeSpan.FromMinutes(10), ctx => IsText(ctx) ? "todos" : null));

            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, ct) => await context.HttpContext.Response.WriteAsJsonAsync(
                new { message = "Vas muy rápido para la demo. Espera unos minutos y vuelve a intentarlo." }, ct);
        });
    }

    // Va después de UseCors: así el navegador también puede leer los rechazos y /status.
    public static void UseDemoMode(this WebApplication app)
    {
        app.UseRateLimiter();
        app.MapGet("/health", () => "ok");
        // La página usa esta: Brave bloquea cualquier onrender.com/health.
        app.MapGet("/status", () => "ok");

        // Antes de abrir el puerto: cuando el API responde, los datos ya están.
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        db.Database.EnsureDeleted();
        db.Database.EnsureCreated();
        app.Services.GetRequiredService<DemoSeed>().Reset(db);
    }

    // Una ventana fija por clave; con clave null la petición no se limita.
    private static PartitionedRateLimiter<HttpContext> Limit(int permits, TimeSpan window, Func<HttpContext, string?> key)
        => PartitionedRateLimiter.Create<HttpContext, string>(ctx => key(ctx) is { } k
            ? RateLimitPartition.GetFixedWindowLimiter(k, _ => new FixedWindowRateLimiterOptions { PermitLimit = permits, Window = window })
            : RateLimitPartition.GetNoLimiter(string.Empty));

    // Solo /api: la negociación de SignalR también es un POST.
    private static bool IsWrite(HttpContext ctx)
        => ctx.Request.Path.StartsWithSegments("/api")
           && !HttpMethods.IsGet(ctx.Request.Method)
           && !HttpMethods.IsHead(ctx.Request.Method)
           && !HttpMethods.IsOptions(ctx.Request.Method);

    private static bool IsText(HttpContext ctx)
    {
        var path = ctx.Request.Path.Value?.TrimEnd('/') ?? "";
        return HttpMethods.IsPost(ctx.Request.Method)
               && (path.EndsWith("/posts", StringComparison.OrdinalIgnoreCase)
                   || path.EndsWith("/comments", StringComparison.OrdinalIgnoreCase));
    }

    // Render está detrás de Cloudflare, que escribe CF-Connecting-IP y no deja que el cliente lo
    // invente. X-Forwarded-For sí admite valores del cliente: solo se usa si falta el otro.
    private static string ClientIp(HttpContext ctx)
        => ctx.Request.Headers["CF-Connecting-IP"].FirstOrDefault()
           ?? ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault()?.Split(',')[0].Trim()
           ?? ctx.Connection.RemoteIpAddress?.ToString()
           ?? "desconocida";

    // SQL Server busca texto sin distinguir mayúsculas; el instr() de SQLite sí las distingue.
    private sealed class CaseInsensitiveSearch : DbConnectionInterceptor
    {
        public override DbConnection ConnectionCreated(ConnectionCreatedEventData eventData, DbConnection result)
        {
            ((SqliteConnection)result).CreateFunction("instr",
                (string text, string term) => text.IndexOf(term, StringComparison.OrdinalIgnoreCase) + 1,
                isDeterministic: true);
            return result;
        }
    }

    // Si el servicio no se duerme, vuelve a los datos iniciales cada cierto tiempo.
    private sealed class DemoReset(IServiceScopeFactory scopes, DemoSeed seed, ILogger<DemoReset> logger) : BackgroundService
    {
        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(ResetEvery);
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                try
                {
                    using var scope = scopes.CreateScope();
                    seed.Reset(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());
                }
                catch (Exception ex)
                {
                    logger.LogError(ex, "No se pudieron restaurar los datos de la demo");
                }
            }
        }
    }
}
