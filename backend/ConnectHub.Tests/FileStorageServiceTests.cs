using Xunit;

namespace ConnectHub.Tests;

public sealed class FileStorageServiceTests : IDisposable
{
    private readonly TestFiles _files = new();

    public void Dispose() => _files.Dispose();

    [Fact]
    public async Task SaveImage_GuardaElArchivoCompleto()
    {
        var url = await _files.Storage.SaveImageAsync(TestFiles.Image(TestFiles.Png), "posts", 7);

        Assert.StartsWith("/uploads/posts/7-", url);
        Assert.Equal(TestFiles.Png, await File.ReadAllBytesAsync(_files.PathOf(url)));
    }

    [Theory]
    [InlineData("<html><script>alert(1)</script></html>")]
    [InlineData("RIFF1234WAVE")]
    [InlineData("x")]
    public async Task SaveImage_RechazaContenidoQueNoEsImagen(string content)
    {
        var file = TestFiles.Image(System.Text.Encoding.UTF8.GetBytes(content));
        await Assert.ThrowsAsync<ArgumentException>(() => _files.Storage.SaveImageAsync(file, "posts", 7));
    }

    [Fact]
    public async Task SaveImage_AceptaJpgYWebp()
    {
        var jpg = TestFiles.Image(new byte[] { 0xFF, 0xD8, 0xFF, 0xE0, 0, 0 }, "a.jpg", "image/jpeg");
        var webp = TestFiles.Image("RIFF1234WEBPVP8 "u8.ToArray(), "a.webp", "image/webp");

        Assert.EndsWith(".jpg", await _files.Storage.SaveImageAsync(jpg, "posts", 7));
        Assert.EndsWith(".webp", await _files.Storage.SaveImageAsync(webp, "posts", 7));
    }

    [Fact]
    public async Task IsOwnPostImage_SoloAceptaLasSubidasPorElUsuario()
    {
        var url = await _files.Storage.SaveImageAsync(TestFiles.Image(TestFiles.Png), "posts", 7);
        var avatar = await _files.Storage.SaveImageAsync(TestFiles.Image(TestFiles.Png), "avatars", 7);

        Assert.True(_files.Storage.IsOwnPostImage(url, 7));
        Assert.False(_files.Storage.IsOwnPostImage(url, 8));
        Assert.False(_files.Storage.IsOwnPostImage(avatar, 7));
        Assert.False(_files.Storage.IsOwnPostImage("https://example.com/rastreo.png", 7));
        Assert.False(_files.Storage.IsOwnPostImage($"/uploads/posts/7-{Guid.NewGuid()}.png", 7)); // no existe
    }

    [Fact]
    public async Task Delete_NoSaleDeUploads()
    {
        var url = await _files.Storage.SaveImageAsync(TestFiles.Image(TestFiles.Png), "avatars", 7);
        var ajeno = _files.PathOf("/index.html");
        await File.WriteAllTextAsync(ajeno, "no tocar");

        _files.Storage.Delete("/uploads/../index.html");
        _files.Storage.Delete(url);

        Assert.True(File.Exists(ajeno));
        Assert.False(File.Exists(_files.PathOf(url)));
    }
}
