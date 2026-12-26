import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subscription, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FollowResponse, Post, UserProfile } from '../models/models';

@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiHost}/api/users`;

  // Mi propio perfil: la sesión no trae la foto y la necesitan la cuenta y los formularios.
  me = signal<UserProfile | null>(null);
  private meRequest?: Subscription;

  loadMe(userId: number) {
    // Si entró otro usuario, que no vea la foto del anterior.
    this.meRequest?.unsubscribe();
    this.me.set(null);
    this.meRequest = this.getProfile(userId).subscribe({ next: p => this.me.set(p), error: () => {} });
  }

  getProfile(id: number): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.apiUrl}/${id}`);
  }

  getUserPosts(id: number): Observable<Post[]> {
    return this.http.get<Post[]>(`${this.apiUrl}/${id}/posts`);
  }

  follow(id: number): Observable<FollowResponse> {
    return this.http.post<FollowResponse>(`${this.apiUrl}/${id}/follow`, {});
  }

  unfollow(id: number): Observable<FollowResponse> {
    return this.http.delete<FollowResponse>(`${this.apiUrl}/${id}/follow`);
  }

  updateBio(bio: string): Observable<{ id: number; username: string; bio?: string; avatarUrl?: string }> {
    return this.http.put<{ id: number; username: string; bio?: string; avatarUrl?: string }>(
      `${this.apiUrl}/me`, { bio });
  }

  uploadAvatar(file: File): Observable<{ avatarUrl: string }> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<{ avatarUrl: string }>(`${this.apiUrl}/me/avatar`, fd)
      .pipe(tap(res => this.me.update(me => me && { ...me, avatarUrl: res.avatarUrl })));
  }
}
