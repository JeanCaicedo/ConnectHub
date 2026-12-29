import { Component, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../environments/environment';
import { PostService } from '../core/services/post.service';
import { AuthService } from '../core/services/auth.service';
import { demoReason } from '../core/services/demo.service';
import { Post } from '../core/models/models';
import { AvatarComponent } from './avatar.component';
import { AutofocusDirective } from './autofocus.directive';
import { IconComponent } from './icon.component';
import { FullDatePipe, TimeAgoPipe } from './time-ago.pipe';
import { PostCommentsComponent } from '../features/feed/post-comments.component';

@Component({
  selector: 'app-post-card',
  standalone: true,
  imports: [RouterLink, AutofocusDirective, AvatarComponent, IconComponent, FullDatePipe, TimeAgoPipe, PostCommentsComponent],
  template: `
    <article>
      <a [routerLink]="['/profile', post().userId]" tabindex="-1" aria-hidden="true">
        <app-avatar [name]="post().username" [url]="post().userAvatarUrl" />
      </a>

      <div class="body">
        <header>
          <a [routerLink]="['/profile', post().userId]" class="author">{{ '@' + post().username }}</a>
          <time [attr.datetime]="post().createdAt" [title]="post().createdAt | fullDate">{{ post().createdAt | timeAgo }}</time>
        </header>

        <p class="content">
          @for (seg of segments(post().content); track $index) {
            @if (seg.tag) {
              <a [routerLink]="['/search']" [queryParams]="{ q: '#' + seg.text }">#{{ seg.text }}</a>
            } @else {
              <span>{{ seg.text }}</span>
            }
          }
        </p>

        @if (post().imageUrl) {
          <img class="post-image" [src]="imageSrc(post().imageUrl!)" [alt]="'Imagen publicada por @' + post().username" />
        }

        <div class="post-actions">
          <button
            type="button"
            class="btn-ghost like"
            [class.liked]="post().isLikedByCurrentUser"
            [attr.aria-pressed]="post().isLikedByCurrentUser"
            (click)="toggleLike()"
          >
            <app-icon name="heart" [filled]="post().isLikedByCurrentUser" />
            {{ post().likesCount }}<span class="sr-only"> me gusta</span>
          </button>
          <button type="button" class="btn-ghost" [attr.aria-expanded]="showComments()" (click)="showComments.set(!showComments())">
            <app-icon name="comment" [filled]="showComments()" />
            {{ post().commentsCount }}<span class="sr-only"> comentarios</span>
          </button>

          @if (post().userId === auth.currentUser()?.userId) {
            <span class="own">
              @if (confirming()) {
                <button type="button" class="btn-ghost" appAutofocus (click)="confirming.set(false)">Cancelar</button>
                <button type="button" class="btn-ghost danger" (click)="remove()">Sí, eliminar</button>
              } @else {
                <button type="button" class="btn-ghost" aria-label="Eliminar publicación"
                        [appAutofocus]="confirming() === false" (click)="confirming.set(true)">
                  <app-icon name="trash" />
                </button>
              }
            </span>
          }
        </div>

        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

        @if (showComments()) {
          <app-post-comments
            [postId]="post().id"
            (countChanged)="commentsCount.emit($event)"
          />
        }
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; }
    article { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 1rem; padding: 1.5rem 0 1rem; border-bottom: 1px solid var(--border); }
    header { display: flex; flex-wrap: wrap; gap: .125rem .625rem; align-items: baseline; }
    .author { color: var(--text); font-size: 1.0625rem; font-weight: 700; }
    time { color: var(--muted); font-size: .9375rem; }
    .content { margin-top: .125rem; font-size: 1.125rem; line-height: 1.5; white-space: pre-line; }
    .content a { font-weight: 550; }
    .post-image { display: block; width: 100%; max-height: 30rem; margin-top: .875rem; border-radius: 20px; background: var(--surface); object-fit: cover; }
    .post-actions { display: flex; align-items: center; gap: .25rem; margin: .5rem 0 0 -.75rem; font-variant-numeric: tabular-nums; }
    .own { display: flex; margin-left: auto; }
    .like:hover { background: var(--like-soft); color: var(--like); }
    .liked { color: var(--like); }
    .liked app-icon { animation: beat .35s cubic-bezier(.16, 1, .3, 1); }
    @keyframes beat { from { transform: scale(.6); } }
    @media (max-width: 47.99rem) {
      article { gap: .75rem; --size: 2.5rem; }
      .content { font-size: 1.0625rem; }
    }
  `]
})
export class PostCardComponent {
  post = input.required<Post>();
  // Avisamos al padre cuando este post se borra, para quitarlo de su lista.
  deleted = output<number>();
  // Nuevo conteo de comentarios (para que el padre actualice su copia del post).
  commentsCount = output<number>();

  private postService = inject(PostService);
  auth = inject(AuthService);

  showComments = signal(false);
  // null: aún no se ha pedido confirmar. Al pasar a false, el foco vuelve al botón de eliminar.
  confirming = signal<boolean | null>(null);
  error = signal<string | null>(null);

  // Las imagenes se sirven desde el backend con ruta relativa (/uploads/...).
  private apiHost = environment.apiHost;
  imageSrc(url: string): string {
    return url.startsWith('http') ? url : `${this.apiHost}${url}`;
  }

  // Divide el contenido en segmentos de texto y de #hashtag para poder
  // renderizar los hashtags como enlaces a la búsqueda.
  // El patrón acepta tildes y ñ, igual que \w en .NET (HashtagParser en el backend).
  segments(content: string): { text: string; tag: boolean }[] {
    // Al dividir con un grupo de captura, las posiciones impares son los hashtags.
    return content.split(/(#[\p{L}\p{Mn}\p{Nd}\p{Pc}]+)/gu)
      .map((part, i) => i % 2 === 1
        ? { text: part.slice(1), tag: true }
        : { text: part, tag: false })
      .filter(seg => seg.text.length > 0);
  }

  toggleLike() {
    const p = this.post();
    const wasLiked = p.isLikedByCurrentUser;

    // Optimistic update sobre el objeto (el padre mantiene la referencia).
    p.isLikedByCurrentUser = !wasLiked;
    p.likesCount += wasLiked ? -1 : 1;

    const request = wasLiked
      ? this.postService.unlike(p.id)
      : this.postService.like(p.id);

    request.subscribe({
      next: (res) => {
        p.isLikedByCurrentUser = res.liked;
        p.likesCount = res.likesCount;
      },
      error: () => {
        // Revertir si falla
        p.isLikedByCurrentUser = wasLiked;
        p.likesCount += wasLiked ? 1 : -1;
      }
    });
  }

  remove() {
    const id = this.post().id;
    this.confirming.set(false);
    this.error.set(null);
    this.postService.delete(id).subscribe({
      next: () => this.deleted.emit(id),
      error: (err) => this.error.set(demoReason(err) ?? 'No se pudo eliminar la publicación. Inténtalo de nuevo.')
    });
  }
}
