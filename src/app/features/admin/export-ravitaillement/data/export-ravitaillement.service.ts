import { Injectable } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { BaseApiService } from '../../../../core/services/http/base-api.service';
import { SKIP_ERROR_HANDLING } from '../../../../core/services/http/api-error.util';
import { ApiError } from '../../../../core/models/common/api-response.model';
import {
  ExportCatalogue,
  ExportFile,
  ExportFormat,
  ExportPreview,
  ExportRequest,
  FormulaTestResult,
} from '../../../../core/models/ravitaillement/export-ravitaillement.model';
import { FuelExportError } from '../../../ravitaillement/data/demande-carburant.service';

/** /ravitaillement-export/* — the « Export ravitaillement » page (administrators). */
@Injectable({ providedIn: 'root' })
export class ExportRavitaillementService extends BaseApiService {
  protected readonly resourcePath = 'ravitaillement-export';

  catalogue(): Observable<ExportCatalogue> {
    return this.http.get<ExportCatalogue>(`${this.resourceUrl()}/catalogue`);
  }

  /** The page shows the refusal of a preview itself (a sentence under the table): the global toast would say it twice. */
  preview(request: ExportRequest): Observable<ExportPreview> {
    return this.http.post<ExportPreview>(`${this.resourceUrl()}/preview`, request, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  /** A formula tried on the first row, without saving the column. Silent: the answer carries its own message. */
  formulaTest(request: ExportRequest, candidate: { key?: string; label: string; formula: string }): Observable<FormulaTestResult> {
    return this.http.post<FormulaTestResult>(`${this.resourceUrl()}/formula-test`, { ...request, candidate }, { headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }

  /**
   * The file: Excel by default; when the selection is too big for a workbook the server answers 422 with `suggestion: 'csv'`
   * and the CSV is fetched instead (no dead end). Any other refusal becomes a FuelExportError carrying the server's sentence,
   * to show as is.
   */
  download(request: ExportRequest, filenameBase: string): Observable<ExportFile> {
    const xlsx = (): Observable<ExportFile> => this.fetch(request, 'xlsx').pipe(map((blob) => ({ blob, filename: `${filenameBase}.xlsx`, switchedToCsv: false })));

    return xlsx().pipe(
      catchError((error: ApiError) => {
        if (error?.status !== 422) {
          return throwError(() => error);
        }
        if (error.details?.['suggestion'] === 'csv') {
          return this.fetch(request, 'csv').pipe(map((blob): ExportFile => ({ blob, filename: `${filenameBase}.csv`, switchedToCsv: true })));
        }
        return throwError(() => new FuelExportError(error.message));
      }),
    );
  }

  private fetch(request: ExportRequest, format: ExportFormat): Observable<Blob> {
    return this.http.post(`${this.resourceUrl()}/download`, { ...request, format }, { responseType: 'blob', headers: { [SKIP_ERROR_HANDLING]: '1' } });
  }
}
