using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using ConnectHub.API.Data;
using ConnectHub.API.Demo;
using ConnectHub.API.DTOs;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ConnectHub.Tests;

// Arranca la aplicación entera en modo demo y la usa por HTTP, como el navegador.
public sealed class DemoModeTests : IClassFixture<DemoModeTests.DemoApp>
{
    public sealed class DemoApp : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Production");
            builder.UseSetting("Demo:Enabled", "true");
            builder.UseSetting("Jwt:Key", "clave-de-pruebas-con-mas-de-32-caracteres");
        }
    }

    private readonly DemoApp _app;

    public DemoModeTests(DemoApp app) => _app = app;

    [Fact]
    public async Task LosDatosInicialesLlenanTodasLasVistas()
    {
        var nora = await Login("nora.vega@example.com");

        var feed = await nora.GetFromJsonAsync<PagedResult<PostDto>>("/api/posts");
        Assert.Equal(10, feed!.Items.Count);
        Assert.True(feed.HasMore);
        Assert.All(feed.Items, p => Assert.True(p.CreatedAt < DateTime.UtcNow));
        Assert.NotEmpty((await nora.GetFromJsonAsync<PagedResult<PostDto>>("/api/posts/feed"))!.Items);
        Assert.Equal(3, await nora.GetFromJsonAsync<int>("/api/notifications/unread-count"));

        foreach (var chart in new[] { "posts-per-day", "likes-received", "followers-growth" })
        {
            var days = await nora.GetFromJsonAsync<List<DailyCountDto>>($"/api/me/stats/{chart}?utcOffset=-300");
            Assert.Equal(30, days!.Count);
            Assert.True(days.Sum(d => d.Count) > 0, chart);
        }
        Assert.Equal(5, (await nora.GetFromJsonAsync<List<TopPostDto>>("/api/me/stats/top-posts"))!.Count);
    }

    [Fact]
    public async Task BuscarYEntrarNoDistinguenMayusculas_ComoEnSqlServer()
    {
        var client = await Login("NORA.VEGA@example.com");

        var result = await client.GetFromJsonAsync<SearchResultDto>("/api/search?q=MAPA");
        Assert.NotEmpty(result!.Posts);
        Assert.Contains((await client.GetFromJsonAsync<SearchResultDto>("/api/search?q=Nora"))!.Users, u => u.Username == "nora.vega");
        Assert.NotEmpty((await client.GetFromJsonAsync<SearchResultDto>("/api/search?q=%23DISEÑO"))!.Posts);
    }

    [Fact]
    public async Task NoPermiteCuentasFotosBioEnlacesNiTextosLargos()
    {
        var nora = await Login("nora.vega@example.com");

        await Rejected(await nora.PostAsJsonAsync("/api/auth/register",
            new { username = "alguien", email = "alguien@example.com", password = "secreta1" }), "no crea cuentas");
        await Rejected(await nora.PutAsJsonAsync("/api/users/me", new { bio = "otra" }), "bio");
        var photo = new ByteArrayContent(TestFiles.Png);
        photo.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        await Rejected(await nora.PostAsync("/api/posts/upload-image",
            new MultipartFormDataContent { { photo, "file", "a.png" } }), "fotos");
        await Rejected(await nora.PostAsJsonAsync("/api/posts", new { content = "mira https://example.com" }), "enlaces");
        await Rejected(await nora.PostAsJsonAsync("/api/posts/1/comments", new { content = "mira WWW.example.com" }), "enlaces");
        await Rejected(await nora.PostAsJsonAsync("/api/posts", new { content = "mira acorta.do/x1" }), "enlaces");
        await Rejected(await nora.PostAsJsonAsync("/api/posts", new { content = new string('a', 281) }), "280");
        await Rejected(await nora.PostAsJsonAsync("/api/posts", new { content = "a" + new string('\n', 11) + "b" }), "saltos de línea");
    }

    [Fact]
    public async Task LoInicialNoSeBorra_YLoDeLasVisitasSi()
    {
        var nora = await Login("nora.vega@example.com");
        using var scope = _app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var seedPost = await db.Posts.Where(p => p.UserId == 1).Select(p => p.Id).FirstAsync();
        var seedComment = await db.Comments.Where(c => c.UserId == 1).Select(c => c.Id).FirstAsync();

        await Rejected(await nora.DeleteAsync($"/api/posts/{seedPost}"), "no se puede eliminar");
        await Rejected(await nora.DeleteAsync($"/api/comments/{seedComment}"), "no se puede eliminar");

        var mine = await (await nora.PostAsJsonAsync("/api/posts", new { content = "hola #demo" })).Content.ReadFromJsonAsync<PostDto>();
        Assert.Equal(HttpStatusCode.NoContent, (await nora.DeleteAsync($"/api/posts/{mine!.Id}")).StatusCode);
    }

    [Fact]
    public async Task RestaurarQuitaLoDeLasVisitas_YConservaLasSesiones()
    {
        var nora = await Login("nora.vega@example.com");
        (await nora.PostAsJsonAsync("/api/posts", new { content = "algo de una visita #temporal" })).EnsureSuccessStatusCode();
        Assert.Single((await nora.GetFromJsonAsync<SearchResultDto>("/api/search?q=%23temporal"))!.Posts);
        var seeded = await SeededIds(nora);

        using (var scope = _app.Services.CreateScope())
            _app.Services.GetRequiredService<DemoSeed>().Reset(scope.ServiceProvider.GetRequiredService<ApplicationDbContext>());

        Assert.Empty((await nora.GetFromJsonAsync<SearchResultDto>("/api/search?q=%23temporal"))!.Posts);
        Assert.Equal("nora.vega", (await nora.GetFromJsonAsync<UserProfileDto>("/api/users/1"))!.Username);
        Assert.Equal(3, await nora.GetFromJsonAsync<int>("/api/notifications/unread-count"));
        // Una página abierta sigue funcionando: lo inicial conserva sus Id.
        Assert.Equal(seeded, await SeededIds(nora));
    }

    private static async Task<List<(int Post, int Comment)>> SeededIds(HttpClient client)
    {
        var ids = new List<(int, int)>();
        foreach (var post in (await client.GetFromJsonAsync<SearchResultDto>("/api/search?q=%23mapas"))!.Posts)
        foreach (var comment in (await client.GetFromJsonAsync<List<CommentDto>>($"/api/posts/{post.Id}/comments"))!)
            ids.Add((post.Id, comment.Id));
        Assert.NotEmpty(ids);
        return ids;
    }

    [Fact]
    public async Task LimitaPorIp_SinBloquearALosDemas()
    {
        var abusiva = await Login("nora.vega@example.com");
        var otra = await Login("tomas.dev@example.com");

        for (var i = 0; i < 10; i++)
            Assert.Equal(HttpStatusCode.Created, (await abusiva.PostAsJsonAsync("/api/posts", new { content = $"número {i}" })).StatusCode);
        var rejected = await abusiva.PostAsJsonAsync("/api/posts", new { content = "una más" });

        Assert.Equal(HttpStatusCode.TooManyRequests, rejected.StatusCode);
        Assert.Contains("muy rápido", (await rejected.Content.ReadFromJsonAsync<Dictionary<string, string>>())!["message"]);
        Assert.Equal(HttpStatusCode.OK, (await abusiva.GetAsync("/api/posts")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await otra.PostAsJsonAsync("/api/posts", new { content = "hola" })).StatusCode);
    }

    private static async Task Rejected(HttpResponseMessage response, string reason)
    {
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Contains(reason, (await response.Content.ReadFromJsonAsync<Dictionary<string, string>>())!["message"]);
    }

    private static int _lastIp;

    // Cada cliente llega desde una IP distinta, para que los límites de una prueba no toquen a otra.
    private async Task<HttpClient> Login(string email)
    {
        var client = _app.CreateClient();
        client.DefaultRequestHeaders.Add("X-Forwarded-For", $"203.0.113.{Interlocked.Increment(ref _lastIp)}, 10.0.0.1");
        var response = await client.PostAsJsonAsync("/api/auth/login", new { email, password = DemoSeed.Password });
        response.EnsureSuccessStatusCode();
        var session = await response.Content.ReadFromJsonAsync<AuthResponseDto>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", session!.Token);
        return client;
    }
}
