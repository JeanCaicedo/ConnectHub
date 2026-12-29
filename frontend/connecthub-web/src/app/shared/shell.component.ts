import { Component, OnInit, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/services/auth.service';
import { ThemeService } from '../core/services/theme.service';
import { UserService } from '../core/services/user.service';
import { environment } from '../../environments/environment';
import { AvatarComponent } from './avatar.component';
import { DemoNoticeComponent } from './demo-notice.component';
import { IconComponent } from './icon.component';
import { LogoComponent } from './logo.component';
import { NotificationsBellComponent } from './notifications-bell.component';

// Marco de las vistas con sesión: navegación, cuenta y panel de notificaciones.
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet, RouterLink, RouterLinkActive,
    AvatarComponent, DemoNoticeComponent, IconComponent, LogoComponent, NotificationsBellComponent
  ],
  template: `
    <a class="skip" href="#contenido" (click)="$event.preventDefault(); content.focus()">Saltar al contenido</a>

    <header>
      <a class="logo" routerLink="/feed" aria-label="ConnectHub, ir al inicio"><app-logo /></a>

      <nav aria-label="Principal">
        <a class="nav-item" routerLink="/feed" routerLinkActive="active" ariaCurrentWhenActive="page">
          <app-icon name="home" /><span>Inicio</span>
        </a>
        <a class="nav-item" routerLink="/search" routerLinkActive="active" ariaCurrentWhenActive="page">
          <app-icon name="search" /><span>Buscar</span>
        </a>
        <app-notifications-bell #bell />
        <a class="nav-item" routerLink="/dashboard" routerLinkActive="active" ariaCurrentWhenActive="page">
          <app-icon name="chart" /><span>Estadísticas</span>
        </a>
        <a class="nav-item" [routerLink]="['/profile', user.userId]" routerLinkActive="active" ariaCurrentWhenActive="page">
          <app-icon name="user" /><span>Mi perfil</span>
        </a>
      </nav>

      <div class="account">
        <div class="who">
          <app-avatar [name]="user.username" [url]="users.me()?.avatarUrl" />
          <strong>{{ '@' + user.username }}</strong>
        </div>
        <button type="button" (click)="theme.toggle()">
          <app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" />
          <span>{{ theme.theme() === 'dark' ? 'Tema claro' : 'Tema oscuro' }}</span>
        </button>
        <button type="button" (click)="logout()">
          <app-icon name="logout" /><span>Cerrar sesión</span>
        </button>
      </div>
    </header>

    <main #content id="contenido" tabindex="-1" [class.with-panel]="bell.open()">
      @if (demo) { <app-demo-notice /> }
      <router-outlet />
    </main>
  `,
  styleUrl: './shell.component.scss'
})
export class ShellComponent implements OnInit {
  private auth = inject(AuthService);
  demo = environment.demo;
  theme = inject(ThemeService);
  users = inject(UserService);
  private router = inject(Router);

  // Fijo: el marco nace y muere con la sesión, y al cerrarla el signal ya es null.
  user = this.auth.currentUser()!;

  ngOnInit() {
    this.users.loadMe(this.user.userId);
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
