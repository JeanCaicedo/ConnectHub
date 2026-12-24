using System.Text.RegularExpressions;

namespace ConnectHub.API.Services;

// Encapsula la validación y el guardado de imágenes en disco.
// Vive en la capa Services para no meter esta lógica en los controllers.
public class FileStorageService
{
    private readonly IWebHostEnvironment _env;
    private readonly ILogger<FileStorageService> _logger;

    // Límites y tipos permitidos (no confiar en el cliente: validamos en el servidor).
    private const long MaxBytes = 5 * 1024 * 1024; // 5 MB
    private static readonly string[] AllowedExtensions = { ".jpg", ".jpeg", ".png", ".webp" };
    private static readonly string[] AllowedContentTypes = { "image/jpeg", "image/png", "image/webp" };

    public FileStorageService(IWebHostEnvironment env, ILogger<FileStorageService> logger)
    {
        _env = env;
        _logger = logger;
    }

    // WebRootPath puede ser null si wwwroot no existe.
    private string WebRoot => _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot");

    // Guarda la imagen en wwwroot/uploads/{subfolder} y devuelve la URL relativa
    // (p. ej. /uploads/posts/7-xxxx.jpg). Lanza ArgumentException si no es válida.
    public async Task<string> SaveImageAsync(IFormFile file, string subfolder, int userId)
    {
        if (file is null || file.Length == 0)
            throw new ArgumentException("No se envió ningún archivo.");

        if (file.Length > MaxBytes)
            throw new ArgumentException("La imagen supera el tamaño máximo de 5 MB.");

        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!AllowedExtensions.Contains(extension))
            throw new ArgumentException("Formato no permitido. Usa jpg, png o webp.");

        if (!AllowedContentTypes.Contains(file.ContentType))
            throw new ArgumentException("Tipo de contenido no permitido.");

        // La extensión y el Content-Type los pone el cliente; el contenido no engaña.
        await using var source = file.OpenReadStream();
        var header = new byte[12];
        var read = await source.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false);
        if (!HasImageSignature(header.AsSpan(0, read)))
            throw new ArgumentException("El archivo no es una imagen jpg, png o webp válida.");
        source.Position = 0;

        var targetDir = Path.Combine(WebRoot, "uploads", subfolder);
        Directory.CreateDirectory(targetDir);

        // Nombre único con GUID para evitar colisiones y adivinación de nombres.
        // El prefijo es quien la subió: así nadie puede usar (ni borrar) la de otro.
        var fileName = $"{userId}-{Guid.NewGuid()}{extension}";
        var fullPath = Path.Combine(targetDir, fileName);

        await using var stream = new FileStream(fullPath, FileMode.Create);
        await source.CopyToAsync(stream);

        // URL pública relativa; el frontend le antepone el host del API.
        return $"/uploads/{subfolder}/{fileName}";
    }

    // True si la URL es de una imagen de post que existe y que subió ese usuario.
    // Descarta direcciones externas y rutas con "..".
    public bool IsOwnPostImage(string url, int userId)
        => Regex.IsMatch(url, $@"\A/uploads/posts/{userId}-[0-9a-f-]{{36}}\.(jpg|jpeg|png|webp)\z")
           && File.Exists(ToFullPath(url));

    // Borra un archivo subido. Ignora cualquier ruta que quede fuera de /uploads.
    public void Delete(string url)
    {
        var uploadsRoot = Path.GetFullPath(Path.Combine(WebRoot, "uploads")) + Path.DirectorySeparatorChar;
        var fullPath = ToFullPath(url);
        if (!fullPath.StartsWith(uploadsRoot, StringComparison.Ordinal)) return;

        try
        {
            File.Delete(fullPath);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            // La BD ya se actualizó: que falle el borrado no debe romper la petición.
            _logger.LogWarning(ex, "No se pudo borrar {Url}", url);
        }
    }

    private string ToFullPath(string url)
        => Path.GetFullPath(Path.Combine(WebRoot, url.TrimStart('/')));

    // Primeros bytes de cada formato permitido.
    private static bool HasImageSignature(ReadOnlySpan<byte> header)
        => header.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF })                                  // JPG
           || header.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }) // PNG
           || (header.Length >= 12 && header.StartsWith("RIFF"u8) && header[8..12].SequenceEqual("WEBP"u8));
}
