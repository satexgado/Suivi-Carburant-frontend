import { ApiError } from '../models/common/api-response.model';

/** The server answered « not yours » or « not there »: anything else is a failure worth retrying. */
export function isRefusal(error: unknown): boolean {
  const status = (error as Partial<ApiError> | null)?.status;
  return status === 403 || status === 404;
}
