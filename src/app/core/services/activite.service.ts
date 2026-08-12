import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Activite } from '../models/activite.model';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ActiviteService {
  private apiUrl = `${environment.apiUrl}/activites`;

  constructor(private http: HttpClient) {}

  getAll(params?: { branche_id?: number; type?: string; date_debut?: string; date_fin?: string }): Observable<Activite[]> {
    let httpParams = new HttpParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          httpParams = httpParams.set(key, value.toString());
        }
      });
    }
    return this.http.get<Activite[]>(this.apiUrl, { params: httpParams });
  }

  getOne(id: number): Observable<Activite> {
    return this.http.get<Activite>(`${this.apiUrl}/${id}`);
  }

  create(data: any): Observable<Activite> {
    return this.http.post<Activite>(this.apiUrl, data);
  }

  update(id: number, data: any): Observable<Activite> {
    return this.http.put<Activite>(`${this.apiUrl}/${id}`, data);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}