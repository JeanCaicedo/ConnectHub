using System.ComponentModel.DataAnnotations;
using ConnectHub.API.Data;
using ConnectHub.API.DTOs;
using ConnectHub.API.Helpers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ConnectHub.API.Controllers;

[Authorize]
[ApiController]
[Route("api/me/stats")]
public class StatsController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private const int Days = 30;
    // Los husos reales van de UTC-12 a UTC+14.
    private const int MaxOffset = 14 * 60;

    public StatsController(ApplicationDbContext db)
    {
        _db = db;
    }

    // Los tres endpoints por día aceptan ?utcOffset=, los minutos de diferencia con UTC de
    // quien consulta (-300 en Colombia): los días son los de su calendario, no los de UTC.

    // GET /api/me/stats/posts-per-day -> mis posts por día (últimos 30 días, con ceros)
    [HttpGet("posts-per-day")]
    public async Task<ActionResult<IEnumerable<DailyCountDto>>> PostsPerDay(
        [FromQuery, Range(-MaxOffset, MaxOffset)] int utcOffset = 0)
    {
        if (User.GetUserId() is not { } userId) return Unauthorized();
        var firstDay = FirstDay(utcOffset);
        var since = firstDay.AddMinutes(-utcOffset);

        // GroupBy por fecha local: EF lo traduce a DATEADD + CONVERT(date, ...) + GROUP BY.
        var raw = await _db.Posts
            .Where(p => p.UserId == userId && p.CreatedAt >= since)
            .GroupBy(p => p.CreatedAt.AddMinutes(utcOffset).Date)
            .Select(g => new { Date = g.Key, Count = g.Count() })
            .ToListAsync();

        return Ok(FillDays(raw.ToDictionary(x => x.Date, x => x.Count), firstDay));
    }

    // GET /api/me/stats/likes-received -> likes recibidos por día en mis posts
    [HttpGet("likes-received")]
    public async Task<ActionResult<IEnumerable<DailyCountDto>>> LikesReceived(
        [FromQuery, Range(-MaxOffset, MaxOffset)] int utcOffset = 0)
    {
        if (User.GetUserId() is not { } userId) return Unauthorized();
        var firstDay = FirstDay(utcOffset);
        var since = firstDay.AddMinutes(-utcOffset);

        var raw = await _db.Likes
            .Where(l => l.Post.UserId == userId && l.CreatedAt >= since)
            .GroupBy(l => l.CreatedAt.AddMinutes(utcOffset).Date)
            .Select(g => new { Date = g.Key, Count = g.Count() })
            .ToListAsync();

        return Ok(FillDays(raw.ToDictionary(x => x.Date, x => x.Count), firstDay));
    }

    // GET /api/me/stats/followers-growth -> seguidores acumulados por día
    [HttpGet("followers-growth")]
    public async Task<ActionResult<IEnumerable<DailyCountDto>>> FollowersGrowth(
        [FromQuery, Range(-MaxOffset, MaxOffset)] int utcOffset = 0)
    {
        if (User.GetUserId() is not { } userId) return Unauthorized();
        var firstDay = FirstDay(utcOffset);
        var since = firstDay.AddMinutes(-utcOffset);

        // Seguidores que ya tenía antes de la ventana (línea base).
        var baseline = await _db.Follows.CountAsync(f => f.FollowedId == userId && f.CreatedAt < since);

        var perDay = await _db.Follows
            .Where(f => f.FollowedId == userId && f.CreatedAt >= since)
            .GroupBy(f => f.CreatedAt.AddMinutes(utcOffset).Date)
            .Select(g => new { Date = g.Key, Count = g.Count() })
            .ToListAsync();

        var map = perDay.ToDictionary(x => x.Date, x => x.Count);

        // Acumulado: cada día suma los nuevos seguidores al total previo.
        var result = new List<DailyCountDto>();
        var running = baseline;
        for (var i = 0; i < Days; i++)
        {
            var day = firstDay.AddDays(i);
            running += map.GetValueOrDefault(day, 0);
            result.Add(new DailyCountDto { Date = DateOnly.FromDateTime(day), Count = running });
        }

        return Ok(result);
    }

    // GET /api/me/stats/top-posts -> mis 5 posts con más interacción
    [HttpGet("top-posts")]
    public async Task<ActionResult<IEnumerable<TopPostDto>>> TopPosts()
    {
        if (User.GetUserId() is not { } userId) return Unauthorized();

        var top = await _db.Posts
            .Where(p => p.UserId == userId)
            .Select(p => new TopPostDto
            {
                Id = p.Id,
                Content = p.Content.Length > 80 ? p.Content.Substring(0, 80) + "..." : p.Content,
                LikesCount = p.Likes.Count,
                CommentsCount = p.Comments.Count
            })
            .OrderByDescending(t => t.LikesCount + t.CommentsCount)
            .Take(5)
            .ToListAsync();

        return Ok(top);
    }

    // GET /api/me/stats/engagement-rate -> resumen de interacción
    [HttpGet("engagement-rate")]
    public async Task<ActionResult<EngagementDto>> EngagementRate()
    {
        if (User.GetUserId() is not { } userId) return Unauthorized();

        var postsCount = await _db.Posts.CountAsync(p => p.UserId == userId);
        var likesReceived = await _db.Likes.CountAsync(l => l.Post.UserId == userId);
        var commentsReceived = await _db.Comments.CountAsync(c => c.Post.UserId == userId);
        var followersCount = await _db.Follows.CountAsync(f => f.FollowedId == userId);

        var rate = postsCount == 0
            ? 0
            : Math.Round((double)(likesReceived + commentsReceived) / postsCount, 2);

        return Ok(new EngagementDto
        {
            PostsCount = postsCount,
            LikesReceived = likesReceived,
            CommentsReceived = commentsReceived,
            FollowersCount = followersCount,
            EngagementRate = rate
        });
    }

    // Primer día de la ventana (hoy incluido) en el calendario de quien consulta.
    private static DateTime FirstDay(int utcOffset)
        => DateTime.UtcNow.AddMinutes(utcOffset).Date.AddDays(-(Days - 1));

    // Rellena los días sin datos con 0, para que el gráfico tenga 30 puntos continuos.
    private static List<DailyCountDto> FillDays(Dictionary<DateTime, int> map, DateTime firstDay)
    {
        var result = new List<DailyCountDto>();
        for (var i = 0; i < Days; i++)
        {
            var day = firstDay.AddDays(i);
            result.Add(new DailyCountDto { Date = DateOnly.FromDateTime(day), Count = map.GetValueOrDefault(day, 0) });
        }
        return result;
    }
}
