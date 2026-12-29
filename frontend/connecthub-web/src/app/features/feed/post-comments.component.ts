import { Component, Injector, OnInit, afterNextRender, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CommentService } from '../../core/services/comment.service';
import { AuthService } from '../../core/services/auth.service';
import { MAX_TEXT, demoReason } from '../../core/services/demo.service';
import { UserService } from '../../core/services/user.service';
import { Comment } from '../../core/models/models';
import { AutofocusDirective } from '../../shared/autofocus.directive';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { FullDatePipe, TimeAgoPipe } from '../../shared/time-ago.pipe';

@Component({
  selector: 'app-post-comments',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, NgTemplateOutlet, AutofocusDirective, AvatarComponent, IconComponent, FullDatePipe, TimeAgoPipe],
  template: `
    @if (loading()) {
      <div class="skeleton" aria-hidden="true"></div>
      <p class="sr-only" role="status">Cargando comentarios</p>
    } @else if (failed()) {
      <p class="error" role="alert">No se pudieron cargar los comentarios.
        <button type="button" class="btn-ghost danger" (click)="load()">Reintentar</button>
      </p>
    } @else {
      <ul>
        @for (c of comments(); track c.id) {
          <li [class.has-replies]="c.replies.length > 0 || replyingTo() === c.id">
            <ng-container *ngTemplateOutlet="bubble; context: { $implicit: c, root: c }" />

            @if (c.replies.length > 0 || replyingTo() === c.id) {
              <ul class="replies">
                @for (r of c.replies; track r.id) {
                  <li><ng-container *ngTemplateOutlet="bubble; context: { $implicit: r, root: c }" /></li>
                }
                @if (replyingTo() === c.id) {
                  <li><ng-container *ngTemplateOutlet="composer" /></li>
                }
              </ul>
            }
          </li>
        } @empty {
          <li class="muted">Todavía no hay comentarios. Escribe el primero.</li>
        }
      </ul>

      @if (replyingTo() === null) { <ng-container *ngTemplateOutlet="composer" /> }
    }

    <ng-template #bubble let-c let-root="root">
      <div class="comment">
        <app-avatar [name]="c.username" [url]="c.userAvatarUrl" />
        <div>
          <div class="bubble" [class.own]="c.userId === auth.currentUser()?.userId">
            <a [routerLink]="['/profile', c.userId]">{{ '@' + c.username }}</a>
            <p>{{ c.content }}</p>
          </div>
          <div class="meta">
            <time [attr.datetime]="c.createdAt" [title]="c.createdAt | fullDate">{{ c.createdAt | timeAgo }}</time>
            @if (confirming() === c.id) {
              <button type="button" appAutofocus (click)="closeConfirm(c.id)">Cancelar</button>
              <button type="button" class="danger" (click)="remove(c.id, c === root ? undefined : root.id)">Sí, eliminar</button>
            } @else {
              @if (c === root) { <button type="button" [id]="'responder-' + c.id" (click)="replyingTo.set(c.id)">Responder</button> }
              @if (c.userId === auth.currentUser()?.userId) {
                <button type="button" [id]="'eliminar-' + c.id" (click)="confirming.set(c.id)">Eliminar</button>
              }
            }
          </div>
        </div>
      </div>
    </ng-template>

    <ng-template #composer>
      <form [formGroup]="form" (ngSubmit)="submit()" (keydown.escape)="cancelReply()">
        <app-avatar [name]="auth.currentUser()?.username ?? ''" [url]="users.me()?.avatarUrl" />
        <input
          [appAutofocus]="replyingTo() !== null"
          formControlName="content"
          autocomplete="off"
          [attr.maxlength]="maxText"
          [placeholder]="replyingTo() ? 'Escribe una respuesta' : 'Escribe un comentario'"
          [attr.aria-label]="replyingTo() ? 'Responder' : 'Comentar'"
        />
        <button type="submit" class="btn small" [disabled]="form.invalid || sending()">
          {{ replyingTo() ? 'Responder' : 'Comentar' }}
        </button>
        @if (replyingTo()) {
          <button type="button" class="btn-ghost" aria-label="Cancelar respuesta" (click)="cancelReply()"><app-icon name="close" /></button>
        }
      </form>
    </ng-template>

    @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
  `,
  styleUrl: './post-comments.component.scss'
})
export class PostCommentsComponent implements OnInit {
  // input() de señal: el padre pasa el postId. Angular 18 moderno.
  postId = input.required<number>();
  // Avisamos al padre cuando cambia el conteo para que actualice su badge.
  countChanged = output<number>();

  maxText = MAX_TEXT;
  private commentService = inject(CommentService);
  private fb = inject(FormBuilder);
  private injector = inject(Injector);
  auth = inject(AuthService);
  users = inject(UserService);

  comments = signal<Comment[]>([]);
  loading = signal(true);
  failed = signal(false);
  sending = signal(false);
  error = signal<string | null>(null);
  replyingTo = signal<number | null>(null);
  confirming = signal<number | null>(null);

  form = this.fb.nonNullable.group({
    content: ['', [Validators.required, Validators.maxLength(MAX_TEXT)]]
  });

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.failed.set(false);
    this.commentService.getForPost(this.postId()).subscribe({
      next: (data) => {
        this.comments.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      }
    });
  }

  cancelReply() {
    this.returnFocus(`responder-${this.replyingTo()}`);
    this.replyingTo.set(null);
  }

  closeConfirm(commentId: number) {
    this.returnFocus(`eliminar-${commentId}`);
    this.confirming.set(null);
  }

  // Devuelve el foco al botón que abrió lo que se acaba de cerrar, salvo que ya esté en otro sitio.
  private returnFocus(id: string) {
    afterNextRender(() => {
      if (document.activeElement === document.body) document.getElementById(id)?.focus();
    }, { injector: this.injector });
  }

  submit() {
    if (this.form.invalid || this.sending()) return;
    this.sending.set(true);
    this.error.set(null);

    const parentId = this.replyingTo() ?? undefined;
    this.commentService.add(this.postId(), {
      content: this.form.getRawValue().content,
      parentCommentId: parentId
    }).subscribe({
      next: (created) => {
        if (created.parentCommentId) {
          // Es una respuesta: la colgamos del comentario raiz correspondiente.
          this.comments.update(list => list.map(c =>
            c.id === created.parentCommentId
              ? { ...c, replies: [...c.replies, created] }
              : c
          ));
        } else {
          this.comments.update(list => [...list, created]);
        }
        this.form.reset();
        this.cancelReply();
        this.sending.set(false);
        this.emitCount();
      },
      error: (err) => {
        this.sending.set(false);
        this.error.set(demoReason(err) ?? 'No se pudo enviar el comentario. Inténtalo de nuevo.');
      }
    });
  }

  remove(commentId: number, parentId?: number) {
    this.closeConfirm(commentId);
    this.error.set(null);
    this.commentService.delete(commentId).subscribe({
      next: () => {
        if (parentId) {
          // Borrar una respuesta: la quitamos de su raiz.
          this.comments.update(list => list.map(c =>
            c.id === parentId
              ? { ...c, replies: c.replies.filter(r => r.id !== commentId) }
              : c
          ));
        } else {
          // Borrar un raiz: se va con todas sus respuestas.
          this.comments.update(list => list.filter(c => c.id !== commentId));
          // Si se le estaba respondiendo, el campo vuelve al final de la lista.
          if (this.replyingTo() === commentId) this.replyingTo.set(null);
        }
        this.emitCount();
      },
      error: (err) => this.error.set(demoReason(err) ?? 'No se pudo eliminar el comentario. Inténtalo de nuevo.')
    });
  }

  // Conteo total = raices + todas sus respuestas.
  private emitCount() {
    const total = this.comments().reduce((sum, c) => sum + 1 + c.replies.length, 0);
    this.countChanged.emit(total);
  }
}
