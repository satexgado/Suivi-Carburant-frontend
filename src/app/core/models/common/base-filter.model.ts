import { PaginationParams } from './pagination.model';

/**
 * Base shape for feature list filters. Extend this in each feature's filter
 * model (e.g. `ClientFilter extends BaseFilter`) so a single object carries
 * both pagination/search and entity-specific criteria into `BaseApiService.getList`.
 */
export interface BaseFilter extends PaginationParams {}
