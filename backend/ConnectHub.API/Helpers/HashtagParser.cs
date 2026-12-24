using System.Text.RegularExpressions;

namespace ConnectHub.API.Helpers;

// Lógica pura de extracción de hashtags, aislada para poder testearla
// sin base de datos ni controllers.
public static class HashtagParser
{
    private static readonly Regex HashtagRegex = new(@"#(\w+)", RegexOptions.Compiled);

    // Mismo límite que la columna Hashtag.Name.
    private const int MaxLength = 100;

    // Devuelve los hashtags únicos, en minúsculas y sin la almohadilla.
    // Los que pasan de MaxLength se ignoran: el post se publica igual, sin ese vínculo.
    public static IReadOnlyList<string> Extract(string? content)
    {
        if (string.IsNullOrWhiteSpace(content))
            return Array.Empty<string>();

        return HashtagRegex.Matches(content)
            .Select(m => m.Groups[1].Value.ToLowerInvariant())
            .Where(name => name.Length <= MaxLength)
            .Distinct()
            .ToList();
    }
}
