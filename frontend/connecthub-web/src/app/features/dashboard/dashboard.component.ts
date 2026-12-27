import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BaseChartDirective } from 'ng2-charts';
import { ChartData, ChartOptions } from 'chart.js';
import { forkJoin } from 'rxjs';
import { StatsService } from '../../core/services/stats.service';
import { ThemeService } from '../../core/services/theme.service';
import { DailyCount, Engagement, TopPost } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Los mismos tonos que las variables CSS: el canvas no puede leerlas directamente.
const COLORS = {
  light: {
    likes: '#d11a55', followers: '#00857f', posts: '#1a1c1e',
    text: '#59605f', grid: '#dfe4e2', surface: '#f3f5f4', tooltip: '#1a1c1e', onTooltip: '#ffffff'
  },
  dark: {
    likes: '#ff7a9f', followers: '#45c4b8', posts: '#ffcb2f',
    text: '#a6b0ae', grid: '#343c40', surface: '#1f2427', tooltip: '#eff2f0', onTooltip: '#1a1c1e'
  }
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, BaseChartDirective, IconComponent],
  template: `
    @let e = engagement();
    <div class="dash">
      <h1>Tus estadísticas</h1>

      @if (loading()) {
        <p class="sr-only" role="status">Cargando estadísticas</p>
        <div class="totals skeleton" aria-hidden="true"></div>
        <div class="grid" aria-hidden="true">
          <div class="skeleton likes"></div><div class="skeleton followers"></div>
          <div class="skeleton posts"></div><div class="skeleton top"></div>
        </div>
      } @else if (failed()) {
        <div class="empty">
          <h2>No pudimos cargar tus estadísticas</h2>
          <p>Revisa tu conexión y vuelve a intentarlo.</p>
          <button type="button" class="btn" (click)="load()">Reintentar</button>
        </div>
      } @else if (e) {
        <dl class="totals">
          <div class="lead"><dt>interacciones en promedio por publicación</dt><dd>{{ format(e.engagementRate) }}</dd></div>
          <div><dt>Publicaciones</dt><dd>{{ format(e.postsCount) }}</dd></div>
          <div><dt>Me gusta</dt><dd>{{ format(e.likesReceived) }}</dd></div>
          <div><dt>Comentarios</dt><dd>{{ format(e.commentsReceived) }}</dd></div>
          <div><dt>Seguidores</dt><dd>{{ format(e.followersCount) }}</dd></div>
        </dl>

        <div class="grid">
          <section class="likes">
            <h2>Me gusta por día</h2>
            <p class="muted">{{ likesSummary() }}</p>
            <div class="canvas">
              <canvas baseChart type="bar" role="img" [attr.aria-label]="'Me gusta por día. ' + likesSummary()"
                      [data]="likesChart()" [options]="barOptions()"></canvas>
            </div>
          </section>

          <section class="followers">
            <h2>Seguidores</h2>
            <p class="muted">{{ followersSummary() }}</p>
            <div class="canvas">
              <canvas baseChart type="line" role="img" [attr.aria-label]="'Seguidores acumulados. ' + followersSummary()"
                      [data]="followersChart()" [options]="lineOptions()"></canvas>
            </div>
          </section>

          <section class="posts">
            <h2>Publicaciones por día</h2>
            <p class="muted">{{ postsSummary() }}</p>
            <div class="canvas">
              <canvas baseChart type="bar" role="img" [attr.aria-label]="'Publicaciones por día. ' + postsSummary()"
                      [data]="postsChart()" [options]="barOptions()"></canvas>
            </div>
          </section>

          <section class="top">
            <h2>Tus publicaciones con más interacción</h2>
            @if (topPosts().length === 0) {
              <p class="muted">Cuando publiques, aquí verás qué gustó más. <a routerLink="/feed">Escribir algo</a></p>
            } @else {
              <ol>
                @for (p of topPosts(); track p.id) {
                  <li>
                    <p>{{ p.content }}</p>
                    <span class="metrics">
                      <span><app-icon name="heart" [filled]="true" />{{ p.likesCount }}<span class="sr-only"> me gusta</span></span>
                      <span><app-icon name="comment" [filled]="true" />{{ p.commentsCount }}<span class="sr-only"> comentarios</span></span>
                    </span>
                    <span class="bar" aria-hidden="true" [style.width.%]="100 * (p.likesCount + p.commentsCount) / topMax()">
                      <span [style.flex-grow]="p.likesCount"></span><span [style.flex-grow]="p.commentsCount"></span>
                    </span>
                  </li>
                }
              </ol>
            }
          </section>
        </div>
      }
    </div>
  `,
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {
  private stats = inject(StatsService);
  private theme = inject(ThemeService);

  postsPerDay = signal<DailyCount[]>([]);
  likes = signal<DailyCount[]>([]);
  followers = signal<DailyCount[]>([]);
  topPosts = signal<TopPost[]>([]);
  engagement = signal<Engagement | null>(null);
  loading = signal(true);
  failed = signal(false);

  private colors = computed(() => COLORS[this.theme.theme()]);

  // computed(): el gráfico se recalcula solo cuando cambia su señal fuente (o el tema).
  postsChart = computed(() => this.toBars(this.postsPerDay(), this.colors().posts));
  likesChart = computed(() => this.toBars(this.likes(), this.colors().likes));
  followersChart = computed(() => this.toSteps(this.followers(), this.colors().followers));

  // Los seguidores son un acumulado: con más de unos pocos, el eje no arranca en cero para que
  // se vea el cambio.
  barOptions = computed(() => this.chartOptions(true) as ChartOptions<'bar'>);
  lineOptions = computed(() => this.chartOptions((this.followers()[0]?.count ?? 0) < 10) as ChartOptions<'line'>);

  likesSummary = computed(() => this.dailySummary(this.likes()));
  postsSummary = computed(() => this.dailySummary(this.postsPerDay()));
  followersSummary = computed(() => {
    const data = this.followers();
    const gained = data.length ? data[data.length - 1].count - data[0].count : 0;
    return gained > 0 ? `${this.format(gained)} más que hace 30 días.` : 'Sin cambios en 30 días.';
  });
  topMax = computed(() => Math.max(1, ...this.topPosts().map(p => p.likesCount + p.commentsCount)));

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.failed.set(false);
    forkJoin({
      posts: this.stats.postsPerDay(),
      likes: this.stats.likesReceived(),
      followers: this.stats.followersGrowth(),
      top: this.stats.topPosts(),
      engagement: this.stats.engagement()
    }).subscribe({
      next: d => {
        this.postsPerDay.set(d.posts);
        this.likes.set(d.likes);
        this.followers.set(d.followers);
        this.topPosts.set(d.top);
        this.engagement.set(d.engagement);
        this.loading.set(false);
      },
      error: () => {
        this.failed.set(true);
        this.loading.set(false);
      }
    });
  }

  format(value: number): string {
    return value.toLocaleString('es-CO', { maximumFractionDigits: 1 });
  }

  // "168 en 30 días. El mejor fue el 12 dic, con 14."
  private dailySummary(data: DailyCount[]): string {
    const total = data.reduce((sum, d) => sum + d.count, 0);
    if (total === 0) return 'Nada en los últimos 30 días.';
    const best = data.reduce((a, b) => (b.count > a.count ? b : a));
    // Con uno por día no hay un mejor día que contar.
    if (best.count === 1) return `${this.format(total)} en 30 días.`;
    return `${this.format(total)} en 30 días. El mejor fue el ${this.shortDate(best.date)}, con ${this.format(best.count)}.`;
  }

  private toBars(data: DailyCount[], color: string): ChartData<'bar'> {
    return {
      labels: data.map(d => this.shortDate(d.date)),
      datasets: [{ data: data.map(d => d.count), backgroundColor: color, borderRadius: 4, maxBarThickness: 20 }]
    };
  }

  private toSteps(data: DailyCount[], color: string): ChartData<'line'> {
    return {
      labels: data.map(d => this.shortDate(d.date)),
      datasets: [{
        data: data.map(d => d.count),
        borderColor: color,
        backgroundColor: color + '1f',
        borderWidth: 2.5,
        fill: 'start',
        // Escalones: entre un día y otro no hay valores intermedios que dibujar.
        stepped: 'before',
        // Solo se marca hoy, el último punto.
        pointRadius: data.map((_, i) => (i === data.length - 1 ? 6 : 0)),
        pointHoverRadius: 6,
        pointBackgroundColor: color,
        pointBorderColor: this.colors().surface,
        pointBorderWidth: 2,
        clip: false
      }]
    };
  }

  private chartOptions(beginAtZero: boolean): ChartOptions<'bar' | 'line'> {
    const c = this.colors();
    const font = { family: 'Gabarito', size: 13 };
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 500 },
      // El valor aparece al pasar por el día, sin tener que acertarle a la barra.
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: c.tooltip,
          titleColor: c.onTooltip,
          bodyColor: c.onTooltip,
          titleFont: { ...font, weight: 'normal' },
          bodyFont: { ...font, size: 16, weight: 'bold' },
          padding: 10,
          cornerRadius: 10,
          displayColors: false
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: c.grid },
          ticks: { color: c.text, font, maxRotation: 0, autoSkipPadding: 24 }
        },
        y: {
          beginAtZero,
          // Que un solo me gusta o un solo seguidor no llene toda la altura.
          suggestedMax: beginAtZero ? 4 : undefined,
          grid: { color: c.grid },
          border: { display: false },
          ticks: { color: c.text, font, precision: 0, maxTicksLimit: 5, padding: 8 }
        }
      }
    };
  }

  // "2026-12-24" -> "24 dic". Sin pasar por Date, que lo leería como medianoche UTC
  // y en Colombia mostraría el día anterior.
  private shortDate(day: string): string {
    const [, month, date] = day.split('-').map(Number);
    return `${date} ${MONTHS[month - 1]}`;
  }
}
