import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { PostService } from '../../core/services/post.service';
import { AuthService } from '../../core/services/auth.service';
import { MAX_TEXT } from '../../core/services/demo.service';
import { UserService } from '../../core/services/user.service';
import { environment } from '../../../environments/environment';
import { Post } from '../../core/models/models';
import { PostCardComponent } from '../../shared/post-card.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-feed',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, PostCardComponent, AvatarComponent, IconComponent],
  template: `
    <div class="page">
      <h1>¿Qué hay de nuevo?</h1>

      <form class="composer" [formGroup]="form" (ngSubmit)="createPost()">
        <app-avatar [name]="auth.currentUser()?.username ?? ''" [url]="users.me()?.avatarUrl" />
        <div class="box">
          <textarea
            formControlName="content"
            aria-label="Nueva publicación"
            placeholder="Cuenta en qué andas. Los #hashtags se enlazan solos."
            [attr.maxlength]="maxText"
            rows="2"
          ></textarea>

          @if (previewUrl()) {
            <div class="preview">
              <img [src]="previewUrl()!" alt="Imagen elegida para la publicación" />
              <button type="button" class="btn small" (click)="clearImage()"><app-icon name="close" />Quitar</button>
            </div>
          }

          <div class="tools">
            @if (demo) {
              <span class="count">Sin fotos en la demo</span>
            } @else {
              <label class="btn-ghost attach" title="JPG, PNG o WebP de hasta 5 MB">
                <app-icon name="image" />Añadir foto
                <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" (change)="onFileSelected($event)" />
              </label>
            }
            @if (form.controls.content.value.length > 0) {
              <span class="count">{{ form.controls.content.value.length }}/{{ maxText }}</span>
            }
            <button type="submit" class="btn small" [disabled]="form.invalid || publishing()">
              {{ publishing() ? 'Publicando…' : 'Publicar' }}
            </button>
          </div>
        </div>
      </form>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }

      <div class="tabs" role="group" aria-label="Qué publicaciones ver">
        <button type="button" [attr.aria-pressed]="scope() === 'global'" (click)="setScope('global')">De todos</button>
        <button type="button" [attr.aria-pressed]="scope() === 'mine'" (click)="setScope('mine')">De quienes sigo</button>
      </div>

      @if (loading()) {
        <p class="sr-only" role="status">Cargando publicaciones</p>
        @for (i of [1, 2, 3]; track i) {
          <div class="ghost" aria-hidden="true">
            <div class="skeleton"></div>
            <div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
          </div>
        }
      } @else if (failed()) {
        <div class="empty">
          <h2>No pudimos cargar las publicaciones</h2>
          <p>Revisa tu conexión y vuelve a intentarlo.</p>
          <button type="button" class="btn" (click)="loadPosts()">Reintentar</button>
        </div>
      } @else if (posts().length === 0) {
        <div class="empty">
          @if (scope() === 'mine') {
            <h2>Aquí verás a quienes sigues</h2>
            <p>Todavía no sigues a nadie, o no han publicado nada.</p>
            <a class="btn" routerLink="/search">Buscar personas</a>
          } @else {
            <h2>Nadie ha publicado todavía</h2>
            <p>Escribe arriba y abre tú la conversación.</p>
          }
        </div>
      } @else {
        @for (post of posts(); track post.id) {
          <app-post-card
            [post]="post"
            (deleted)="onDeleted($event)"
            (commentsCount)="onCommentsCount(post.id, $event)"
          />
        }
        @if (loadingMore()) { <p class="loading-more" role="status">Cargando más publicaciones…</p> }
      }

      <!-- Centinela: cuando entra en viewport, cargamos la siguiente página -->
      <div #sentinel></div>
    </div>
  `,
  styleUrl: './feed.component.scss'
})
export class FeedComponent implements OnInit, AfterViewInit, OnDestroy {
  demo = environment.demo;
  maxText = MAX_TEXT;
  private postService = inject(PostService);
  private fb = inject(FormBuilder);
  auth = inject(AuthService);
  users = inject(UserService);

  @ViewChild('sentinel') sentinel?: ElementRef<HTMLElement>;
  private observer?: IntersectionObserver;
  private request?: Subscription;

  posts = signal<Post[]>([]);
  loading = signal(true);
  loadingMore = signal(false);
  failed = signal(false);
  hasMore = signal(false);
  page = signal(1);
  scope = signal<'global' | 'mine'>('global');
  selectedFile = signal<File | null>(null);
  previewUrl = signal<string | null>(null);
  publishing = signal(false);
  error = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    content: ['', [Validators.required, Validators.maxLength(MAX_TEXT)]]
  });

  ngOnInit() {
    this.loadPosts();
  }

  ngAfterViewInit() {
    // IntersectionObserver: dispara loadMore cuando el centinela se acerca al viewport.
    this.observer = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting) this.loadMore(); },
      { rootMargin: '200px' }
    );
    if (this.sentinel) this.observer.observe(this.sentinel.nativeElement);
  }

  ngOnDestroy() {
    this.observer?.disconnect();
  }

  setScope(scope: 'global' | 'mine') {
    if (this.scope() === scope) return;
    this.scope.set(scope);
    this.loadPosts();
  }

  // Carga (o recarga) desde la página 1.
  loadPosts() {
    this.loading.set(true);
    this.loadingMore.set(false);
    this.failed.set(false);
    this.page.set(1);
    this.fetch(1, data => {
      this.posts.set(data.items);
      this.loading.set(false);
    });
  }

  // Carga la siguiente página y la añade al final (infinite scroll).
  loadMore() {
    if (!this.hasMore() || this.loadingMore() || this.loading()) return;
    const next = this.page() + 1;
    this.loadingMore.set(true);
    this.fetch(next, data => {
      // Si se publicó algo mientras tanto, la página trae otra vez el último ya cargado.
      this.posts.update(curr => [...curr, ...data.items.filter(p => !curr.some(c => c.id === p.id))]);
      this.page.set(next);
      this.loadingMore.set(false);
    });
  }

  private fetch(page: number, done: (data: { items: Post[]; hasMore: boolean }) => void) {
    const req = this.scope() === 'mine'
      ? this.postService.getFeed(page)
      : this.postService.getAll(page);

    // Al cambiar de pestaña, la respuesta que estuviera en camino ya no sirve.
    this.request?.unsubscribe();
    this.request = req.subscribe({
      next: (data) => {
        this.hasMore.set(data.hasMore);
        done(data);
      },
      error: () => {
        // Si falla una página siguiente, lo ya cargado sigue en pantalla.
        this.failed.set(this.loading());
        this.loading.set(false);
        this.loadingMore.set(false);
      }
    });
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Sin esto, volver a elegir la misma foto después de quitarla no avisa.
    input.value = '';
    if (!file) return;
    this.clearImage();
    this.selectedFile.set(file);
    // Preview local con object URL (sin subir todavía al servidor).
    this.previewUrl.set(URL.createObjectURL(file));
  }

  clearImage() {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.selectedFile.set(null);
    this.previewUrl.set(null);
  }

  createPost() {
    if (this.form.invalid || this.publishing()) return;
    this.publishing.set(true);
    this.error.set(null);

    const file = this.selectedFile();
    if (file) {
      // Flujo en dos pasos: subir imagen -> crear post con la URL devuelta.
      this.postService.uploadImage(file).subscribe({
        next: (res) => this.submitPost(res.url),
        error: (err) => this.onPublishError(err)
      });
    } else {
      this.submitPost(undefined);
    }
  }

  private submitPost(imageUrl?: string) {
    this.postService.create({ ...this.form.getRawValue(), imageUrl }).subscribe({
      next: (newPost) => {
        this.posts.update(curr => [newPost, ...curr]);
        this.form.reset();
        this.clearImage();
        this.publishing.set(false);
      },
      error: (err) => this.onPublishError(err)
    });
  }

  private onPublishError(err: HttpErrorResponse) {
    this.error.set(err.error?.message ?? 'No se pudo publicar. Inténtalo de nuevo.');
    this.publishing.set(false);
  }

  onDeleted(id: number) {
    this.posts.update(curr => curr.filter(p => p.id !== id));
  }

  onCommentsCount(postId: number, count: number) {
    this.posts.update(curr =>
      curr.map(p => (p.id === postId ? { ...p, commentsCount: count } : p))
    );
  }
}
