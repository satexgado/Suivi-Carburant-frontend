import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { PaginatedResponse, PaginationParams } from '../../../../core/models/common/pagination.model';
import {
  ExportEntity,
  ImportCommitResult,
  ImportEntity,
  ImportLog,
  ImportPreviewResult,
} from '../../../../core/models/import-export/import-export.model';

@Injectable({ providedIn: 'root' })
export class ImportExportService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/import-export`;

  downloadTemplate(entity: ImportEntity): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/${entity}/template`, { responseType: 'blob' });
  }

  preview(entity: ImportEntity, file: File): Observable<ImportPreviewResult> {
    const formData = new FormData();
    formData.append('fichier', file);
    return this.http.post<ImportPreviewResult>(`${this.baseUrl}/${entity}/preview`, formData);
  }

  commit(entity: ImportEntity, previewToken: string): Observable<ImportCommitResult> {
    return this.http.post<ImportCommitResult>(`${this.baseUrl}/${entity}/commit`, { previewToken });
  }

  /** Handles the next rows of a running import (a few seconds at most) and returns its up-to-date log — called again until it is over. */
  process(id: number): Observable<ImportLog> {
    return this.http.post<ImportLog>(`${this.baseUrl}/logs/${id}/process`, {});
  }

  getLog(id: number): Observable<ImportLog> {
    return this.http.get<ImportLog>(`${this.baseUrl}/logs/${id}`);
  }

  listLogs(params?: PaginationParams): Observable<PaginatedResponse<ImportLog>> {
    let httpParams = new HttpParams();
    Object.entries(params ?? {}).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get<PaginatedResponse<ImportLog>>(`${this.baseUrl}/logs`, { params: httpParams });
  }

  downloadErrorReport(importLogId: number, format: 'xlsx' | 'csv' = 'xlsx'): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/logs/${importLogId}/error-report`, {
      params: { format },
      responseType: 'blob',
    });
  }

  /** Used both by the Import/Export screen's centralized "Exporter tout" and by the
   * "Exporter en Excel" toolbar buttons on the Clients/Véhicules/Dossiers list screens
   * (which pass their current search/filter state; `all=true` ignores it). */
  exportData(entity: ExportEntity, filters: object = {}, all = false): Observable<Blob> {
    let httpParams = new HttpParams();
    if (all) {
      httpParams = httpParams.set('all', '1');
    }
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    });
    return this.http.get(`${this.baseUrl}/${entity}/export`, { params: httpParams, responseType: 'blob' });
  }
}
