/** Query params for paginated list endpoints. */
export interface PaginationParams {
  page?: number;
  per_page?: number;
  search?: string;
  sort?: string;
  direction?: 'asc' | 'desc';
}

/** Laravel-style pagination metadata. */
export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  from?: number;
  to?: number;
  /** Set by the server when a search found nothing but a close plate / name exists ("Vouliez-vous dire … ?"). */
  didYouMean?: { label: string; search: string };
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}
