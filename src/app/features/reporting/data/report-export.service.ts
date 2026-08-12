import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ImportLog } from '../../../core/models/import-export/import-export.model';
import {
  AsyncExportResponse,
  ChartExportPayload,
  ExportFormat,
  TableExportPayload,
} from '../../../core/models/reporting/reporting.model';

export type ExportResult = { kind: 'file'; blob: Blob } | { kind: 'async'; exportLogId: number };

/**
 * Bloc-3 export trigger. A chart/series export is always small and synchronous
 * (200 + file blob). A table export is synchronous below ~5000 filtered rows, async
 * (202 + {exportLogId}) above — see ReportExportController. Reading the response as a
 * blob either way and branching on HTTP status lets one call handle both outcomes
 * without a separate "probe" request.
 */
@Injectable({ providedIn: 'root' })
export class ReportExportService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/reporting`;

  export(payload: ChartExportPayload | TableExportPayload, format: ExportFormat): Observable<ExportResult> {
    return this.http.post(`${this.apiUrl}/export/${format}`, payload, { observe: 'response', responseType: 'blob' }).pipe(
      switchMap((response) => {
        if (response.status === 202) {
          return this.parseAsyncBody(response.body as Blob).pipe(map((body) => ({ kind: 'async' as const, exportLogId: body.exportLogId })));
        }
        return [{ kind: 'file' as const, blob: response.body as Blob }];
      })
    );
  }

  pollExportLog(id: number): Observable<ImportLog> {
    return this.http.get<ImportLog>(`${this.apiUrl}/exports/${id}`);
  }

  downloadExport(id: number): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/exports/${id}/download`, { responseType: 'blob' });
  }

  private parseAsyncBody(blob: Blob): Observable<AsyncExportResponse> {
    return new Observable((subscriber) => {
      blob
        .text()
        .then((text) => {
          subscriber.next(JSON.parse(text) as AsyncExportResponse);
          subscriber.complete();
        })
        .catch((err) => subscriber.error(err));
    });
  }
}
