import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Formateur } from '../models/formateur.model';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class FormateurService {
  private apiUrl = `${environment.apiUrl}/formateurs`;

  constructor(private http: HttpClient) {}

  getAll(): Observable<Formateur[]> {
    return this.http.get<Formateur[]>(this.apiUrl);
  }

  getOne(id: number): Observable<Formateur> {
    return this.http.get<Formateur>(`${this.apiUrl}/${id}`);
  }

  create(data: any): Observable<Formateur> {
    return this.http.post<Formateur>(this.apiUrl, data);
  }

  update(id: number, data: any): Observable<Formateur> {
    return this.http.put<Formateur>(`${this.apiUrl}/${id}`, data);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}