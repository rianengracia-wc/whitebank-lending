## MODIFIED Requirements

### Requirement: Requests are logged as structured JSON without sensitive data
The API SHALL write one structured JSON log line per request containing the request id, method, route pattern (for example `/applications/:id`) instead of the raw path, status code and duration, and SHALL NOT log request bodies, authorization headers, tokens or personal data.

#### Scenario: Log line content
- **WHEN** a client calls `GET /applications/123`
- **THEN** one JSON log line is written with the request id, method, route pattern `/applications/:id`, status code and duration, and the id 123 appears nowhere in it

#### Scenario: Secrets stay out of logs
- **WHEN** a client calls any endpoint with an `Authorization` header and a request body
- **THEN** no log line contains the header value or any part of the body
