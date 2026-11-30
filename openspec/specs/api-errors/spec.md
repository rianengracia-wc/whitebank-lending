# api-errors Specification

## Purpose
Gives every API error one predictable, readable shape that clients and the staff UI can show to people, without ever exposing internals or personal data.

## Requirements

### Requirement: Errors use the problem JSON format
The API SHALL answer every error with content type `application/problem+json` and a body holding `type`, `title`, `status`, a human-readable `detail`, `instance` and the `requestId` of the request.

#### Scenario: AC-F1-30 an error has the standard body
- **WHEN** a client causes any error response
- **THEN** the response is `application/problem+json` with type, title, status, detail, instance and a requestId equal to the `X-Request-Id` of that response

### Requirement: Validation errors list the fields
The API SHALL answer invalid input with status 422 and an `errors` list of `{field, message}` entries, one per invalid field.

#### Scenario: AC-F1-30 field-level errors
- **GIVEN** an application request with an amount above the product limit and a missing consent
- **WHEN** it is submitted
- **THEN** the response is 422 and `errors` names each offending field with a readable message

### Requirement: Every error status uses the same format
The API SHALL use the problem format for 401, 403, 404, 409 and 422 responses, including 404 for unknown routes.

#### Scenario: AC-F1-30 unauthorized and forbidden
- **WHEN** a request has no valid token, or a role calls an endpoint outside its permissions
- **THEN** the response is 401 or 403 respectively, in the problem format with a readable detail

#### Scenario: AC-F1-30 not found and conflict
- **WHEN** a client requests an unknown application, an unknown route, or an action that conflicts with the current state
- **THEN** the response is 404 or 409 respectively, in the problem format with a readable detail

### Requirement: Unexpected failures reveal nothing
The API SHALL answer an unexpected failure with status 500 in the problem format, a generic detail, and no stack trace, query text, connection string or personal data.

#### Scenario: AC-F1-30 internal error is generic
- **GIVEN** an unexpected failure whose cause mentions a database query and a connection string
- **WHEN** the client receives the response
- **THEN** it is 500 in the problem format with a generic detail and none of that text
