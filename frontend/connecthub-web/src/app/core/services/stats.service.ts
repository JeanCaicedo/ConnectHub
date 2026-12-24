import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DailyCount, Engagement, TopPost } from '../models/models';

@Injectable({ providedIn: 'root' })
export class StatsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiHost}/api/me/stats`;

  postsPerDay(): Observable<DailyCount[]> {
    return this.daily('posts-per-day');
  }

  likesReceived(): Observable<DailyCount[]> {
    return this.daily('likes-received');
  }

  followersGrowth(): Observable<DailyCount[]> {
    return this.daily('followers-growth');
  }

  topPosts(): Observable<TopPost[]> {
    return this.http.get<TopPost[]>(`${this.apiUrl}/top-posts`);
  }

  engagement(): Observable<Engagement> {
    return this.http.get<Engagement>(`${this.apiUrl}/engagement-rate`);
  }

  // Los días se cuentan en la hora del navegador. getTimezoneOffset() da los minutos
  // con el signo al revés (300 en Colombia, que es UTC-5).
  private daily(path: string): Observable<DailyCount[]> {
    const params = { utcOffset: -new Date().getTimezoneOffset() };
    return this.http.get<DailyCount[]>(`${this.apiUrl}/${path}`, { params });
  }
}
