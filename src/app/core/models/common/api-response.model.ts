/** Standard single-resource API envelope. */
export interface ApiResponse<T> {
  data: T;
  message?: string;
}

/** Validation errors returned by Laravel (HTTP 422). */
export interface ApiValidationErrors {
  message?: string;
  errors: Record<string, string[]>;
}

/** Normalized client-side API error. */
export interface ApiError {
  status: number;
  message: string;
  validationErrors?: Record<string, string[]>;
}
