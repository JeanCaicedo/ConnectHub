import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { SearchService } from '../../core/services/search.service';
import { Post, UserSummary } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { PostCardComponent } from '../../shared/post-card.component';

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [RouterLink, AvatarComponent, IconComponent, PostCardComponent],
  template: `
    <div class="page">
      <h1>Buscar</h1>

      <form role="search" (submit)="$event.preventDefault(); go(box.value)">
        <app-icon name="search" />
        <input #box type="search" [value]="query()" aria-label="Buscar personas, texto o #hashtag"
               placeholder="Personas, texto o #hashtag" />
        <button type="submit" class="btn">Buscar</button>
      </form>

      @if (loading()) {
        <p class="sr-only" role="status">Buscando</p>
        @for (i of [1, 2, 3]; track i) { <div class="skeleton" aria-hidden="true"></div> }
      } @else if (failed()) {
        <div class="empty">
          <h2>La búsqueda no respondió</h2>
          <p>Revisa tu conexión y vuelve a intentarlo.</p>
          <button type="button" class="btn" (click)="run(query())">Reintentar</button>
        </div>
      } @else if (!query()) {
        <div class="empty">
          <h2>¿A quién o qué buscas?</h2>
          <p>Escribe parte de un nombre de usuario, una palabra, o un #hashtag para ver solo ese tema.</p>
        </div>
      } @else if (users().length === 0 && posts().length === 0) {
        <div class="empty" role="status">
          <h2>Nada coincide con «{{ query() }}»</h2>
          <p>Prueba con menos letras o con otra palabra.</p>
        </div>
      } @else {
        @if (users().length > 0) {
          <h2>Personas</h2>
          <ul>
            @for (u of users(); track u.id) {
              <li>
                <a [routerLink]="['/profile', u.id]">
                  <app-avatar [name]="u.username" [url]="u.avatarUrl" />
                  <span><strong>{{ '@' + u.username }}</strong>@if (u.bio) { <span class="bio">{{ u.bio }}</span> }</span>
                </a>
              </li>
            }
          </ul>
        }

        <h2>{{ query().startsWith('#') ? 'Publicaciones con ' + query() : 'Publicaciones' }}</h2>
        @for (p of posts(); track p.id) {
          <app-post-card [post]="p" (deleted)="onDeleted($event)" (commentsCount)="p.commentsCount = $event" />
        } @empty {
          <p class="muted none">Ninguna publicación menciona «{{ query() }}».</p>
        }
      }
    </div>
  `,
  styleUrl: './search.component.scss'
})
export class SearchComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private searchService = inject(SearchService);

  query = signal('');
  posts = signal<Post[]>([]);
  users = signal<UserSummary[]>([]);
  loading = signal(false);
  failed = signal(false);
  private request?: Subscription;

  ngOnInit() {
    // Reaccionar al queryParam 'q' permite que los links de #hashtag funcionen.
    this.route.queryParamMap.subscribe(params => {
      const q = params.get('q') ?? '';
      this.query.set(q);
      if (q) this.run(q);
    });
  }

  go(value: string) {
    const q = value.trim();
    if (q) this.router.navigate(['/search'], { queryParams: { q } });
  }

  run(q: string) {
    this.loading.set(true);
    this.failed.set(false);
    // Si la búsqueda anterior sigue en camino, no debe pisar a esta.
    this.request?.unsubscribe();
    this.request = this.searchService.search(q).subscribe({
      next: res => {
        this.posts.set(res.posts);
        this.users.set(res.users);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      }
    });
  }

  onDeleted(id: number) {
    this.posts.update(curr => curr.filter(p => p.id !== id));
  }
}
