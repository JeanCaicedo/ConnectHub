using ConnectHub.API.Data;
using ConnectHub.API.Helpers;
using ConnectHub.API.Models;
using Microsoft.EntityFrameworkCore;

namespace ConnectHub.API.Demo;

// Datos iniciales de la demo. Las personas y los textos son inventados.
public class DemoSeed
{
    // Pública a propósito: el frontend de la demo entra con ella al pulsar un botón.
    public const string Password = "demo-connecthub";

    // Cuándo se sembró por última vez: todo lo inicial tiene una fecha anterior.
    public DateTime SeededAt { get; private set; }

    // Las dos primeras son las cuentas de prueba. El Id sale de la posición y no cambia al
    // restaurar los datos, para que las sesiones abiertas sigan siendo válidas.
    private static readonly (string Name, string Bio)[] People =
    [
        ("nora.vega", "Analista de datos en formación. Hago mapas con datos abiertos y aprendo a contarlos mejor."),
        ("tomas.dev", "Backend con .NET. Escribo pruebas antes de que me las pidan."),
        ("bruno.ux", "Diseño interfaces y las pruebo solo con el teclado."),
        ("mar.nodos", "Redes, mapas y café. Organizo tardes de datos abiertos."),
        ("ines.datos", "Limpio hojas de cálculo que nadie más quiere abrir."),
        ("luz.lab", "Prototipos rápidos y muchas notas adhesivas."),
        ("sofi.scripts", "Automatizo lo que hago más de dos veces."),
        ("paz.disena", "Color, tipografía y espacio en blanco."),
        ("omar.codigo", "Aprendiendo Angular, una señal a la vez."),
        ("irene.test", "Si no tiene prueba, todavía no funciona."),
        ("gael.movil", "Pruebo todo primero en un teléfono viejo."),
        ("dani.redes", "Servidores pequeños para ideas grandes."),
    ];

    // Vuelve a los datos iniciales. Va en una transacción: quien esté leyendo ve lo de antes o
    // lo de después, nunca una base vacía.
    public void Reset(ApplicationDbContext db)
    {
        using var transaction = db.Database.BeginTransaction();

        db.Notifications.ExecuteDelete();
        db.PostHashtags.ExecuteDelete();
        db.Likes.ExecuteDelete();
        db.Comments.Where(c => c.ParentCommentId != null).ExecuteDelete();
        db.Comments.ExecuteDelete();
        db.Posts.ExecuteDelete();
        db.Hashtags.ExecuteDelete();
        db.Follows.ExecuteDelete();
        db.Users.ExecuteDelete();
        // Los Id empiezan otra vez en 1: así lo inicial conserva los suyos y una página que
        // estuviera abierta puede seguir comentando y dando me gusta sin recargar.
        db.Database.ExecuteSqlRaw("DELETE FROM sqlite_sequence");

        var now = DateTime.UtcNow;
        Seed(db, now);
        db.SaveChanges();
        transaction.Commit();
        SeededAt = now;
    }

    private static void Seed(ApplicationDbContext db, DateTime now)
    {
        // Semilla fija: los me gusta y los seguidores son los mismos en cada siembra.
        var random = new Random(7);
        // Factor mínimo: la contraseña es pública y con 0,1 CPU cada hash normal tarda segundos.
        var demoHash = BCrypt.Net.BCrypt.HashPassword(Password, workFactor: 4);
        var lockedHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString(), workFactor: 4);

        var users = People.Select((p, i) => new User
        {
            Id = i + 1,
            Username = p.Name,
            Email = $"{p.Name}@example.com",
            Bio = p.Bio,
            PasswordHash = i < 2 ? demoHash : lockedHash,
            CreatedAt = now.AddDays(-150 + i * 7)
        }).ToList();
        db.Users.AddRange(users);
        var byName = users.ToDictionary(u => u.Username);
        var nora = byName["nora.vega"];
        var tomas = byName["tomas.dev"];

        var hashtags = new Dictionary<string, Hashtag>();
        var notifications = new List<Notification>();
        void Notify(User to, User from, NotificationType type, Post? post, DateTime at)
            => notifications.Add(new Notification { User = to, FromUser = from, Type = type, Post = post, CreatedAt = at });

        foreach (var (author, at, content, likes, comments) in Posts(now))
        {
            var post = new Post { User = byName[author], Content = content, CreatedAt = at };
            foreach (var name in HashtagParser.Extract(content))
            {
                if (!hashtags.TryGetValue(name, out var hashtag))
                    hashtags[name] = hashtag = new Hashtag { Name = name };
                post.PostHashtags.Add(new PostHashtag { Hashtag = hashtag });
            }

            // Los me gusta llegan durante los dos días siguientes, sin pasarse de ahora.
            var minutes = (int)Math.Min((now - at).TotalMinutes, 2 * 24 * 60);
            foreach (var user in users.Where(u => u != post.User).OrderBy(_ => random.Next()).Take(likes))
            {
                var likedAt = at.AddMinutes(random.Next(1, minutes));
                post.Likes.Add(new Like { User = user, CreatedAt = likedAt });
                Notify(post.User, user, NotificationType.Like, post, likedAt);
            }

            Comment? root = null;
            foreach (var (name, after, text) in comments)
            {
                // Los que empiezan por "> " responden al último comentario raíz.
                var isReply = text.StartsWith("> ");
                var comment = new Comment
                {
                    User = byName[name],
                    Post = post,
                    Content = isReply ? text[2..] : text,
                    CreatedAt = at.AddMinutes(after),
                    ParentComment = isReply ? root : null
                };
                if (!isReply) root = comment;
                post.Comments.Add(comment);
                if (comment.User != post.User) Notify(post.User, comment.User, NotificationType.Comment, post, comment.CreatedAt);
            }
            db.Posts.Add(post);
        }

        foreach (var follower in users)
        foreach (var followed in users.Where(u => u != follower))
        {
            // Nora y Tomás no se siguen, para poder probarlo entre las dos cuentas de prueba.
            if ((follower == nora || follower == tomas) && (followed == nora || followed == tomas)) continue;
            if (followed != nora && random.NextDouble() < .45) continue;

            var at = now.AddMinutes(-random.Next(30, 45 * 24 * 60));
            db.Follows.Add(new Follow { Follower = follower, Followed = followed, CreatedAt = at });
            Notify(followed, follower, NotificationType.Follow, null, at);
        }

        // Solo se verán las de las cuentas de prueba; las tres últimas quedan sin leer.
        foreach (var user in new[] { nora, tomas })
        {
            var latest = notifications.Where(n => n.User == user).OrderByDescending(n => n.CreatedAt).Take(20).ToList();
            foreach (var old in latest.Skip(3)) old.IsRead = true;
            db.Notifications.AddRange(latest);
        }
    }

    private static IEnumerable<(string Author, DateTime At, string Content, int Likes, (string Name, int After, string Text)[] Comments)>
        Posts(DateTime now)
    {
        DateTime Ago(int minutes) => now.AddMinutes(-minutes);
        // Día de calendario y hora de Colombia, que está siempre a UTC-5.
        DateTime Day(int daysAgo, int hour, int minute = 0)
            => now.AddHours(-5).Date.AddDays(-daysAgo).AddHours(hour + 5).AddMinutes(minute);

        return
        [
            ("bruno.ux", Ago(6), "Probé la app solo con el teclado y encontré cuatro botones sin foco visible. Mañana los arreglo. ¿Alguien más hace esta prueba antes de publicar? #accesibilidad", 7,
                [("irene.test", 3, "Yo la tengo en la lista de revisión. Son cinco minutos y siempre aparece algo.")]),
            ("mar.nodos", Ago(52), "El sábado nos juntamos a dibujar mapas con datos abiertos. No hace falta saber de mapas: con curiosidad basta. #mapas #datosabiertos", 9,
                [("nora.vega", 11, "¡Me apunto! ¿Llevo los datos de las paradas de bus?"),
                 ("mar.nodos", 18, "> Sí, y si puedes también los de los andenes."),
                 ("ines.datos", 30, "Yo llevo una hoja ya limpia para empezar rápido.")]),
            ("nora.vega", Ago(130), "Hoy aprendí que la mitad de hacer un mapa es decidir qué no mostrar. Quité tres capas y por fin se entiende. #mapas", 8,
                [("paz.disena", 25, "Lo mismo pasa con los colores: menos y mejor elegidos."),
                 ("nora.vega", 40, "> Eso es lo que sigue en mi lista."),
                 ("luz.lab", 95, "¿Tienes una captura del antes y el después?")]),
            ("tomas.dev", Ago(260), "Media tarde buscando un error que solo salía después de las siete de la noche. Era la zona horaria, siempre es la zona horaria. #dotnet #sql", 10,
                [("sofi.scripts", 14, "Fechas en UTC y se convierten al mostrarlas. No falla."),
                 ("tomas.dev", 22, "> Justo así quedó, y con una prueba para que no vuelva."),
                 ("irene.test", 60, "Una prueba con hora fija y listo. Bien hecho.")]),
            ("omar.codigo", Day(1, 20, 15), "Pasé un componente de observables a señales y quedó en la mitad de líneas. Todavía me cuesta saber cuándo usar cada cosa. #angular", 6,
                [("tomas.dev", 35, "Para estado de pantalla, señales. Para cosas que llegan con el tiempo, observables.")]),
            ("nora.vega", Day(1, 12, 40), "¿Cómo le explicarían qué es una API a alguien que no programa? Yo uso el ejemplo del mesero, pero ya me aburrí de él.", 7,
                [("luz.lab", 20, "Una ventanilla: pides con un formulario y te dan una respuesta, sin entrar a la oficina."),
                 ("dani.redes", 48, "Un enchufe. No sabes qué hay detrás de la pared, pero sabes qué forma tiene."),
                 ("nora.vega", 55, "> El enchufe me lo quedo."),
                 ("gael.movil", 130, "Yo muestro la app del clima y pregunto de dónde saca el dato.")]),
            ("paz.disena", Day(1, 9, 5), "Regla que me sirve: si un botón necesita una explicación al lado, el problema es el texto del botón. #diseño", 9,
                [("bruno.ux", 12, "La voy a imprimir.")]),
            ("irene.test", Day(2, 18, 30), "Una prueba que falla a veces es peor que no tenerla: enseña a ignorar los rojos. #pruebas", 8,
                [("tomas.dev", 16, "La semana pasada borramos tres así y nadie las extrañó."),
                 ("irene.test", 28, "> Borrarlas también es mantenimiento.")]),
            ("nora.vega", Day(3, 19, 10), "Mi primer mapa con datos abiertos: paradas de bus a menos de 300 metros de un colegio. Faltan barrios enteros. #mapas #datosabiertos", 11,
                [("mar.nodos", 9, "Tremendo. Esto hay que mostrarlo el sábado."),
                 ("ines.datos", 33, "¿Los huecos son barrios sin paradas o sin datos?"),
                 ("nora.vega", 50, "> Buena pregunta. Reviso la fuente y lo aclaro en la leyenda."),
                 ("bruno.ux", 240, "La leyenda se lee bien hasta en el teléfono.")]),
            ("gael.movil", Day(3, 8, 20), "Mi teléfono de pruebas tiene siete años. Si la página va bien ahí, va bien en cualquier parte. #rendimiento", 6, []),
            ("ines.datos", Day(4, 16, 45), "Recordatorio: 'Bogota', 'Bogotá' y 'BOGOTÁ ' son tres ciudades distintas para una hoja de cálculo. #datosabiertos", 10,
                [("sofi.scripts", 21, "El espacio al final. Siempre el espacio al final."),
                 ("nora.vega", 70, "Me pasó ayer con los nombres de los barrios.")]),
            ("tomas.dev", Day(5, 21), "¿Paginación o scroll infinito? Puse scroll infinito y ahora echo de menos volver a donde estaba.", 7,
                [("bruno.ux", 18, "Paginación si la gente busca algo; scroll si solo mira."),
                 ("omar.codigo", 90, "Yo guardo la posición al salir y se siente mucho mejor.")]),
            ("nora.vega", Day(6, 13, 30), "Descubrí el índice que faltaba: la consulta pasó de cuatro segundos a casi nada. Me siento invencible hasta el próximo error. #sql", 9,
                [("tomas.dev", 7, "Esa sensación dura una tarde. Disfrútala."),
                 ("dani.redes", 65, "¿Miraste el plan de ejecución o fue intuición?"),
                 ("nora.vega", 80, "> El plan. La intuición me había dicho otra cosa.")]),
            ("luz.lab", Day(7, 10, 15), "Prototipo en papel, diez minutos, cinco personas. Encontramos el mismo problema que en dos semanas de reuniones. #diseño", 8,
                [("paz.disena", 40, "El papel no se cae ni pide actualizarse.")]),
            ("nora.vega", Day(9, 20, 20), "Hoy pedí ayuda después de tres horas atascada. La respuesta tardó dos minutos. La próxima vez pregunto antes. #aprendizaje", 10,
                [("sofi.scripts", 15, "Media hora de intento y después se pregunta. Esa es mi regla."),
                 ("omar.codigo", 34, "Necesitaba leer esto hoy.")]),
            ("sofi.scripts", Day(10, 11), "Automaticé el informe de los lunes. Ahora el lunes tengo tiempo de leerlo. #automatización", 7, []),
            ("dani.redes", Day(11, 17, 25), "Un servidor pequeño bien configurado aguanta más de lo que la gente cree. Lo difícil es resistir la tentación de complicarlo.", 6,
                [("tomas.dev", 55, "Una base de datos, un proceso y copias de seguridad. Con eso se llega lejos.")]),
            ("nora.vega", Day(12, 18, 5), "Cambié un gráfico de torta de nueve porciones por barras ordenadas. Nadie lo pidió y todos lo agradecieron. #datos", 9,
                [("paz.disena", 13, "Nueve porciones es una pizza, no un gráfico."),
                 ("ines.datos", 100, "Ordenar las barras es media explicación.")]),
            ("mar.nodos", Day(13, 15, 40), "Lista de fuentes de datos abiertos que sí se actualizan: cada vez más corta, pero ahí vamos. ¿Cuáles usan? #datosabiertos", 5,
                [("nora.vega", 26, "Las de movilidad de mi ciudad: se actualizan cada mes.")]),
            ("omar.codigo", Day(14, 19, 50), "Primer proyecto en Angular terminado de principio a fin. Pequeño, pero mío. #angular #aprendizaje", 11,
                [("nora.vega", 8, "¡Felicitaciones! Terminar es lo más difícil."),
                 ("irene.test", 31, "¿Con pruebas?"),
                 ("omar.codigo", 37, "> Con dos. Pero buenas.")]),
            ("nora.vega", Day(15, 9, 30), "Apunté todo lo que no entendí esta semana. La lista es larga, pero la de la semana pasada ya la puedo tachar casi entera. #aprendizaje", 8,
                [("luz.lab", 45, "Qué buena forma de ver que sí avanzas.")]),
            ("bruno.ux", Day(17, 12, 10), "El contraste no es una opinión: se mide. Cuatro y medio a uno para texto normal, y se acabó la discusión. #accesibilidad #diseño", 9,
                [("paz.disena", 22, "Y aun así hay que mirarlo a pleno sol.")]),
            ("nora.vega", Day(18, 21, 15), "Las notificaciones ya llegan sin recargar la página. Media tarde para quitar un error y dos minutos para celebrarlo.", 10,
                [("tomas.dev", 6, "Eso se celebra más de dos minutos."),
                 ("gael.movil", 58, "¿También al volver de otra pestaña?")]),
            ("tomas.dev", Day(20, 18, 40), "Leí mi código de hace un año. Funciona, pero hay un comentario que dice 'esto lo arreglo mañana'. #dotnet", 8,
                [("sofi.scripts", 19, "Ese mañana nunca llega. Los míos dicen lo mismo.")]),
            ("nora.vega", Day(22, 14, 20), "Leer la documentación completa antes de preguntar: aburrido, lento y casi siempre la respuesta estaba ahí. #aprendizaje", 6, []),
            ("irene.test", Day(23, 10, 30), "Prueba lo que se rompe, no lo que es fácil de probar. #pruebas", 7,
                [("tomas.dev", 44, "Lo voy a citar en la próxima revisión.")]),
            ("nora.vega", Day(25, 17), "Empecé a llevar un diario de errores: qué pasó, qué creí que era y qué era de verdad. Casi nunca coinciden las dos últimas. #aprendizaje", 9,
                [("irene.test", 27, "Eso vale más que cualquier curso."),
                 ("bruno.ux", 75, "Robo la idea.")]),
            ("nora.vega", Day(28, 11, 45), "¡Hola! Vengo a aprender en público: datos, mapas y todo lo que se rompa por el camino. ¿A quién debería seguir?", 8,
                [("mar.nodos", 10, "Bienvenida. Si te gustan los mapas, ya somos dos."),
                 ("ines.datos", 52, "¡Hola! Por aquí se habla mucho de hojas de cálculo rotas.")]),
        ];
    }
}
