using System.Text;
using ConnectHub.API.Data;
using ConnectHub.API.Demo;
using ConnectHub.API.Helpers;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var builder = WebApplication.CreateBuilder(args);

// ───────── Servicios ─────────

// Controllers + JSON
builder.Services.AddControllers();

// Endpoint explorer + Swagger con soporte para JWT
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "ConnectHub API", Version = "v1" });

    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Description = "JWT Authorization. Escribe: Bearer {tu token}",
        Name = "Authorization",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer"
    });

    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

// DbContext con SQL Server. La demo pública (Demo__Enabled=true) usa SQLite: ver Demo/DemoMode.cs.
var demo = builder.Configuration.GetValue<bool>("Demo:Enabled");
if (demo)
    builder.AddDemoMode();
else
    builder.Services.AddDbContext<ApplicationDbContext>(options =>
        options.UseSqlServer(builder.Configuration.GetConnectionString("DefaultConnection")));

// JWT helper
builder.Services.AddScoped<JwtHelper>();

// Servicio de almacenamiento de archivos (subida de imágenes)
builder.Services.AddScoped<ConnectHub.API.Services.FileStorageService>();

// SignalR + servicio de notificaciones en tiempo real
builder.Services.AddSignalR();
builder.Services.AddScoped<ConnectHub.API.Services.NotificationService>();

// Autenticación JWT.
// La clave NO vive en appsettings.json (estaría commiteada en git). En desarrollo
// viene de User Secrets; en producción, de la variable de entorno Jwt__Key.
var jwtKey = builder.Configuration["Jwt:Key"];
if (string.IsNullOrWhiteSpace(jwtKey))
    throw new InvalidOperationException(
        "Jwt:Key no configurado. En desarrollo ejecuta: " +
        "dotnet user-secrets set \"Jwt:Key\" \"<clave-de-al-menos-32-caracteres>\" " +
        "(desde backend/ConnectHub.API). En producción usa la variable de entorno Jwt__Key.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = builder.Configuration["Jwt:Issuer"],
            ValidAudience = builder.Configuration["Jwt:Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };

        // Los WebSocket no envían el header Authorization, así que SignalR manda el
        // token por query string (?access_token=...). Aquí lo leemos para el hub.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                var path = context.HttpContext.Request.Path;
                if (!string.IsNullOrEmpty(accessToken) && path.StartsWithSegments("/hubs"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();

// CORS para Angular. Los orígenes salen de la configuración (Cors:AllowedOrigins);
// en producción se cambian con la variable de entorno Cors__AllowedOrigins__0.
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngular", policy =>
    {
        policy.WithOrigins(allowedOrigins)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

var app = builder.Build();

// ───────── Pipeline ─────────

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.UseHttpsRedirection();

// Sirve los archivos de wwwroot (imágenes subidas en /uploads/...)
app.UseStaticFiles();

// IMPORTANTE: CORS antes de Authentication
app.UseCors("AllowAngular");
if (demo) app.UseDemoMode();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<ConnectHub.API.Hubs.NotificationHub>("/hubs/notifications");

app.Run();

// Para que las pruebas puedan arrancar la aplicación completa.
public partial class Program;
