using ConnectHub.API.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;

namespace ConnectHub.Tests;

// wwwroot temporal para probar la subida de imágenes sin tocar el del proyecto.
public sealed class TestFiles : IDisposable
{
    public static readonly byte[] Png = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0, 1, 2, 3 };

    private readonly string _root = Directory.CreateTempSubdirectory("connecthub-tests-").FullName;

    public FileStorageService Storage { get; }

    public TestFiles()
    {
        Storage = new FileStorageService(new FakeEnvironment(_root), NullLogger<FileStorageService>.Instance);
    }

    public static IFormFile Image(byte[] content, string name = "foto.png", string contentType = "image/png")
        => new FormFile(new MemoryStream(content), 0, content.Length, "file", name)
        {
            Headers = new HeaderDictionary(),
            ContentType = contentType
        };

    public string PathOf(string url) => Path.Combine(_root, url.TrimStart('/'));

    public void Dispose() => Directory.Delete(_root, recursive: true);

    private sealed class FakeEnvironment(string root) : IWebHostEnvironment
    {
        public string WebRootPath { get; set; } = root;
        public string ContentRootPath { get; set; } = root;
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "ConnectHub.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
