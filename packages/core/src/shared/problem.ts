export interface FieldError {
  field: string;
  message: string;
}

/** RFC 9457 problem details, served as application/problem+json. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  requestId?: string;
  /** A stable machine-readable code for the few problems a screen words itself (S8a: contact rules). */
  code?: string;
  errors?: FieldError[];
}
