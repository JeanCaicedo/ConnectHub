using System.Text.RegularExpressions;
using ConnectHub.API.Controllers;
using ConnectHub.API.Data;
using ConnectHub.API.DTOs;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace ConnectHub.API.Demo;

// Lo que la demo no permite. Todas las visitas comparten las cuentas de prueba, así que nadie
// puede cambiarlas, borrar los datos iniciales ni mostrar fotos o enlaces a los demás.
public class DemoFilter(ApplicationDbContext db, DemoSeed seed) : IAsyncActionFilter
{
    // El mismo límite que MAX_TEXT en el frontend (demo.service.ts).
    private const int MaxTextLength = 280;
    private const int MaxLineBreaks = 10;

    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var error = await BlockedAction(context)
                    ?? context.ActionArguments.Values.Select(TextError).FirstOrDefault(e => e is not null);

        if (error is null)
            await next();
        else
            context.Result = new ObjectResult(new { message = error }) { StatusCode = StatusCodes.Status403Forbidden };
    }

    private async Task<string?> BlockedAction(ActionExecutingContext context)
    {
        switch (((ControllerActionDescriptor)context.ActionDescriptor).ActionName)
        {
            case nameof(AuthController.Register):
                return "La demo no crea cuentas. Entra con una de las de prueba.";
            case nameof(PostsController.UploadImage):
            case nameof(UsersController.UploadAvatar):
                return "La demo no admite fotos.";
            case nameof(UsersController.UpdateMe):
                return "En la demo no se cambia la bio.";
            case nameof(PostsController.Delete) when context.ActionArguments["id"] is int id:
                // Lo inicial es anterior a la última siembra; lo que escriben las visitas, posterior.
                var isSeed = context.Controller is PostsController
                    ? await db.Posts.AnyAsync(p => p.Id == id && p.CreatedAt < seed.SeededAt)
                    : await db.Comments.AnyAsync(c => c.Id == id && c.CreatedAt < seed.SeededAt);
                return isSeed ? "Forma parte de los datos de la demo y no se puede eliminar." : null;
            default:
                return null;
        }
    }

    private static string? TextError(object? argument)
    {
        var text = argument switch
        {
            CreatePostDto post => post.Content,
            CreateCommentDto comment => comment.Content,
            _ => ""
        };
        if (text.Length > MaxTextLength)
            return $"En la demo los textos tienen hasta {MaxTextLength} caracteres.";
        // Una sola publicación llena de líneas en blanco dejaría vacía la primera pantalla de los demás.
        if (Regex.Count(text, @"[\n\v\f\r\u0085\u2028\u2029]") > MaxLineBreaks)
            return $"En la demo los textos tienen hasta {MaxLineBreaks} saltos de línea.";
        // También las direcciones sin protocolo, como las de los acortadores: dominio.com/algo.
        if (Regex.IsMatch(text, @"://|www\.|\w\.[a-z]{2,}/", RegexOptions.IgnoreCase))
            return "En la demo no se pueden publicar enlaces.";
        return null;
    }
}
