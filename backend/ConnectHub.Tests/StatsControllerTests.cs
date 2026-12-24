using System.Security.Claims;
using System.Text.Json;
using ConnectHub.API.Controllers;
using ConnectHub.API.Data;
using ConnectHub.API.DTOs;
using ConnectHub.API.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace ConnectHub.Tests;

// Fechas: salen marcadas como UTC y el dashboard las agrupa por el día de quien consulta.
public sealed class StatsControllerTests : IDisposable
{
    private const int Colombia = -5 * 60;

    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    // Las 8 de la noche de ayer en Colombia, que en UTC ya es hoy.
    private readonly DateOnly _ayer = DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(Colombia)).AddDays(-1);
    private DateTime AnocheUtc => _ayer.ToDateTime(new TimeOnly(20, 0), DateTimeKind.Utc).AddMinutes(-Colombia);

    public StatsControllerTests()
    {
        _connection.Open();
        using var db = NewDb();
        db.Database.EnsureCreated();
        db.Users.AddRange(
            new User { Username = "ana", Email = "ana@example.com", PasswordHash = "x" },
            new User { Username = "luis", Email = "luis@example.com", PasswordHash = "x" });
        db.SaveChanges();

        db.Posts.Add(new Post { Content = "hola", UserId = 1, CreatedAt = AnocheUtc });
        db.SaveChanges();
        db.Likes.Add(new Like { PostId = 1, UserId = 2, CreatedAt = AnocheUtc });
        db.Follows.Add(new Follow { FollowerId = 2, FollowedId = 1, CreatedAt = AnocheUtc });
        db.SaveChanges();
    }

    public void Dispose() => _connection.Dispose();

    [Fact]
    public async Task LasFechasLeidasDeLaBaseSalenEnUtcConZ()
    {
        using var db = NewDb();
        var fecha = await db.Posts.Select(p => p.CreatedAt).SingleAsync();

        Assert.Equal(AnocheUtc, fecha);
        Assert.EndsWith("Z\"", JsonSerializer.Serialize(fecha));
    }

    [Fact]
    public async Task LosDiasSonLosDeLaHoraDeQuienConsulta()
    {
        var posts = Value(await Controller().PostsPerDay(Colombia));
        var likes = Value(await Controller().LikesReceived(Colombia));
        var followers = Value(await Controller().FollowersGrowth(Colombia));

        // Terminan en el hoy de Colombia, y lo de anoche cuenta para ayer.
        foreach (var dias in new[] { posts, likes, followers })
        {
            Assert.Equal(30, dias.Count);
            Assert.Equal(_ayer.AddDays(1), dias[^1].Date);
            Assert.Equal(1, dias.Single(d => d.Date == _ayer).Count);
            Assert.Equal(0, dias.Single(d => d.Date == _ayer.AddDays(-1)).Count);
        }
        Assert.Equal(1, posts.Sum(d => d.Count));
        Assert.Equal(1, likes.Sum(d => d.Count));
        Assert.Equal(1, followers[^1].Count);
        Assert.Equal($"\"{_ayer:yyyy-MM-dd}\"", JsonSerializer.Serialize(posts[^2].Date));
    }

    [Fact]
    public async Task SinZonaLosDiasSonLosDeUtc()
    {
        var posts = Value(await Controller().PostsPerDay());

        Assert.Equal(1, posts.Single(d => d.Date == DateOnly.FromDateTime(AnocheUtc)).Count);
    }

    private static List<DailyCountDto> Value(ActionResult<IEnumerable<DailyCountDto>> result)
        => Assert.IsType<List<DailyCountDto>>(Assert.IsType<OkObjectResult>(result.Result).Value);

    private ApplicationDbContext NewDb()
        => new(new DbContextOptionsBuilder<ApplicationDbContext>().UseSqlite(_connection).Options);

    private StatsController Controller() => new(NewDb())
    {
        ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(
                    new[] { new Claim(ClaimTypes.NameIdentifier, "1") }, "test"))
            }
        }
    };
}
