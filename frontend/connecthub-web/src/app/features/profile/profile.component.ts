import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';
import { UserService } from '../../core/services/user.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';
import { Post, UserProfile } from '../../core/models/models';
import { AutofocusDirective } from '../../shared/autofocus.directive';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { MonthYearPipe } from '../../shared/time-ago.pipe';
import { PostCardComponent } from '../../shared/post-card.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [RouterLink, AutofocusDirective, AvatarComponent, IconComponent, MonthYearPipe, PostCardComponent],
  template: `
    @let p = profile();
    <div class="page">
      @if (loading()) {
        <p class="sr-only" role="status">Cargando perfil</p>
        <div class="skeleton head-ghost" aria-hidden="true"></div>
      } @else if (p) {
        <header>
          <div class="photo">
            <app-avatar [name]="p.username" [url]="p.avatarUrl" />
            @if (isOwnProfile() && !demo) {
              <label title="Cambiar foto: JPG, PNG o WebP de hasta 5 MB">
                <app-icon name="camera" /><span class="sr-only">Cambiar foto</span>
                <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" (change)="onAvatarSelected($event)" />
              </label>
            }
          </div>

          <div class="identity">
            <h1>{{ '@' + p.username }}</h1>
            <p class="muted">Se unió en {{ p.createdAt | monthYear }}</p>
          </div>

          @if (!isOwnProfile()) {
            <button
              type="button"
              class="btn"
              [class.outline]="p.isFollowedByCurrentUser"
              (click)="toggleFollow(p)"
            >
              <app-icon [name]="p.isFollowedByCurrentUser ? 'check' : 'plus'" />
              {{ p.isFollowedByCurrentUser ? 'Siguiendo' : 'Seguir' }}
            </button>
          } @else if (!editing() && !demo) {
            <button type="button" class="btn outline" (click)="editing.set(true)">
              <app-icon name="pencil" />{{ p.bio ? 'Editar bio' : 'Escribir bio' }}
            </button>
          }
        </header>

        @if (editing()) {
          <form class="bio-edit" (submit)="$event.preventDefault(); saveBio(bioInput.value)">
            <label for="bio">Tu bio</label>
            <textarea id="bio" #bioInput appAutofocus [value]="p.bio ?? ''" rows="3" maxlength="500"
                      placeholder="A qué te dedicas, qué te interesa…"></textarea>
            <div>
              <button type="button" class="btn small outline" (click)="editing.set(false)">Cancelar</button>
              <button type="submit" class="btn small">Guardar bio</button>
            </div>
          </form>
        } @else if (p.bio) {
          <p class="bio">{{ p.bio }}</p>
        }
        @if (demo && isOwnProfile()) { <p class="muted">En la demo no se cambian la foto ni la bio.</p> }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

        <p class="stats">
          <span><strong>{{ p.postsCount.toLocaleString('es-CO') }}</strong> {{ p.postsCount === 1 ? 'publicación' : 'publicaciones' }}</span>
          <span><strong>{{ p.followersCount.toLocaleString('es-CO') }}</strong> {{ p.followersCount === 1 ? 'seguidor' : 'seguidores' }}</span>
          <span><strong>{{ p.followingCount.toLocaleString('es-CO') }}</strong> siguiendo</span>
        </p>

        @for (post of posts(); track post.id) {
          <app-post-card [post]="post" (deleted)="onDeleted($event)" (commentsCount)="post.commentsCount = $event" />
        } @empty {
          <div class="empty">
            @if (isOwnProfile()) {
              <h2>Todavía no has publicado</h2>
              <p>Lo que escribas en el inicio quedará también aquí.</p>
              <a class="btn" routerLink="/feed">Escribir algo</a>
            } @else {
              <h2>Sin publicaciones por ahora</h2>
              <p>Si sigues a esta persona, lo próximo que publique saldrá en tu inicio.</p>
            }
          </div>
        }
      } @else if (failed()) {
        <div class="empty">
          <h2>No pudimos cargar este perfil</h2>
          <p>Revisa tu conexión y vuelve a intentarlo.</p>
          <button type="button" class="btn" (click)="load()">Reintentar</button>
        </div>
      } @else {
        <div class="empty">
          <h2>No encontramos este perfil</h2>
          <p>Puede que el enlace esté mal o que la cuenta ya no exista.</p>
          <a class="btn" routerLink="/feed">Volver al inicio</a>
        </div>
      }
    </div>
  `,
  styleUrl: './profile.component.scss'
})
export class ProfileComponent implements OnInit {
  demo = environment.demo;
  private route = inject(ActivatedRoute);
  private userService = inject(UserService);
  auth = inject(AuthService);

  profile = signal<UserProfile | null>(null);
  posts = signal<Post[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  editing = signal(false);
  failed = signal(false);
  private id = 0;
  private request?: Subscription;

  ngOnInit() {
    // paramMap como observable: si navegas de un perfil a otro, recarga.
    this.route.paramMap.subscribe(params => {
      this.id = Number(params.get('id'));
      this.load();
    });
  }

  isOwnProfile(): boolean {
    return this.profile()?.id === this.auth.currentUser()?.userId;
  }

  load() {
    this.loading.set(true);
    this.editing.set(false);
    this.error.set(null);
    this.failed.set(false);
    // Si el perfil anterior sigue en camino, no debe pisar a este.
    this.request?.unsubscribe();
    this.request = forkJoin({
      profile: this.userService.getProfile(this.id),
      posts: this.userService.getUserPosts(this.id)
    }).subscribe({
      next: ({ profile, posts }) => {
        this.profile.set(profile);
        this.posts.set(posts);
        this.loading.set(false);
      },
      error: (err) => {
        this.profile.set(null);
        this.failed.set(err.status !== 404);
        this.loading.set(false);
      }
    });
  }

  toggleFollow(p: UserProfile) {
    const wasFollowing = p.isFollowedByCurrentUser;

    // Optimistic update
    this.profile.update(curr => curr ? {
      ...curr,
      isFollowedByCurrentUser: !wasFollowing,
      followersCount: curr.followersCount + (wasFollowing ? -1 : 1)
    } : curr);

    const request = wasFollowing
      ? this.userService.unfollow(p.id)
      : this.userService.follow(p.id);

    request.subscribe({
      next: (res) => this.profile.update(curr => curr ? {
        ...curr,
        isFollowedByCurrentUser: res.following,
        followersCount: res.followersCount
      } : curr),
      error: () => this.profile.update(curr => curr ? {
        ...curr,
        isFollowedByCurrentUser: wasFollowing,
        followersCount: curr.followersCount + (wasFollowing ? 1 : -1)
      } : curr)
    });
  }

  onDeleted(id: number) {
    this.posts.update(curr => curr.filter(p => p.id !== id));
    this.profile.update(curr => curr && { ...curr, postsCount: curr.postsCount - 1 });
  }

  onAvatarSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Sin esto, volver a elegir la misma foto después de un error no avisa.
    input.value = '';
    if (!file) return;

    this.error.set(null);
    this.userService.uploadAvatar(file).subscribe({
      next: (res) => {
        this.profile.update(curr => curr ? { ...curr, avatarUrl: res.avatarUrl } : curr);
        this.posts.update(curr => curr.map(p => ({ ...p, userAvatarUrl: res.avatarUrl })));
      },
      error: (err) => this.error.set(err?.error?.message ?? 'No se pudo subir la foto.')
    });
  }

  saveBio(bio: string) {
    this.error.set(null);
    this.userService.updateBio(bio).subscribe({
      next: () => {
        this.profile.update(curr => curr ? { ...curr, bio } : curr);
        this.editing.set(false);
      },
      error: () => this.error.set('No se pudo guardar la bio. Inténtalo de nuevo.')
    });
  }
}
