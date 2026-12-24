using System.Security.Claims;
using ConnectHub.API.Controllers;
using ConnectHub.API.Data;
using ConnectHub.API.DTOs;
using ConnectHub.API.Models;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Xunit;

namespace ConnectHub.Tests;

// Prueba el controller contra SQLite en memoria: tiene índices únicos y transacciones,
// que es lo que hace falta aquí, sin necesitar un SQL Server.
public sealed class PostsControllerTests : IDisposable
{
    private readonly TestFiles _files = new();
    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    public PostsControllerTests()
    {
        _connection.Open();
        using var db = NewDb();
        db.Database.EnsureCreated();
        db.Users.AddRange(
            new User { Username = "ana", Email = "ana@example.com", PasswordHash = "x" },
            new User { Username = "luis", Email = "luis@example.com", PasswordHash = "x" });
        db.SaveChanges();
    }

    public void Dispose()
    {
        _connection.Dispose();
        _files.Dispose();
    }

    [Fact]
    public async Task Create_GuardaElPostConSusHashtags_YReutilizaLosExistentes()
    {
        await Controller(1).Create(new CreatePostDto { Content = "hola #programación" });
        await Controller(2).Create(new CreatePostDto { Content = "más #programación y #dotnet" });

        using var db = NewDb();
        Assert.Equal(2, await db.Hashtags.CountAsync());
        Assert.Equal(2, await db.Posts.CountAsync(p => p.PostHashtags.Any(ph => ph.Hashtag.Name == "programación")));
    }

    [Fact]
    public async Task Create_SiOtraPeticionCreaElMismoHashtag_ReintentaSinDuplicarElPost()
    {
        // Simula la carrera: el hashtag aparece justo antes del primer SaveChanges.
        var race = new BeforeFirstSave(() =>
        {
            using var other = NewDb();
            other.Hashtags.Add(new Hashtag { Name = "dotnet" });
            other.SaveChanges();
        });

        var result = await Controller(1, race).Create(new CreatePostDto { Content = "hola #dotnet" });

        var dto = Assert.IsType<PostDto>(Assert.IsType<CreatedAtActionResult>(result.Result).Value);
        Assert.Equal("ana", dto.Username);
        using var db = NewDb();
        Assert.Equal(1, await db.Posts.CountAsync(p => p.PostHashtags.Any()));
        Assert.Equal(1, await db.Posts.CountAsync());
        Assert.Equal(1, await db.Hashtags.CountAsync());
    }

    [Fact]
    public async Task Create_RechazaImagenesExternasOAjenas()
    {
        var deAna = await UploadAs(1);

        var externa = await Controller(2).Create(new CreatePostDto { Content = "a", ImageUrl = "https://example.com/x.png" });
        var ajena = await Controller(2).Create(new CreatePostDto { Content = "b", ImageUrl = deAna });

        Assert.IsType<BadRequestObjectResult>(externa.Result);
        Assert.IsType<BadRequestObjectResult>(ajena.Result);
        using var db = NewDb();
        Assert.Empty(db.Posts);
    }

    [Fact]
    public async Task Delete_BorraLaImagenCuandoYaNingunPostLaUsa()
    {
        var url = await UploadAs(1);
        await Controller(1).Create(new CreatePostDto { Content = "uno", ImageUrl = url });
        await Controller(1).Create(new CreatePostDto { Content = "dos", ImageUrl = url });

        await Controller(1).Delete(1);
        Assert.True(File.Exists(_files.PathOf(url)));

        await Controller(1).Delete(2);
        Assert.False(File.Exists(_files.PathOf(url)));
    }

    private Task<string> UploadAs(int userId)
        => _files.Storage.SaveImageAsync(TestFiles.Image(TestFiles.Png), "posts", userId);

    private ApplicationDbContext NewDb(params IInterceptor[] interceptors)
        => new(new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseSqlite(_connection)
            .AddInterceptors(interceptors)
            .Options);

    // Un controller nuevo por petición, como en la app. Estas acciones no notifican.
    private PostsController Controller(int userId, params IInterceptor[] interceptors)
        => new(NewDb(interceptors), _files.Storage, notifications: null!)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        new[] { new Claim(ClaimTypes.NameIdentifier, userId.ToString()) }, "test"))
                }
            }
        };

    private sealed class BeforeFirstSave(Action action) : SaveChangesInterceptor
    {
        private bool _done;

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (!_done)
            {
                _done = true;
                action();
            }
            return ValueTask.FromResult(result);
        }
    }
}
