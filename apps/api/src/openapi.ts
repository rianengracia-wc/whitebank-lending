import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

/** Builds the OpenAPI document from the controllers and DTOs. It is not served, so it adds no open route. */
export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder().setTitle('WhiteBank Lending API').setVersion('0.1').addBearerAuth().build();
  return SwaggerModule.createDocument(app, config);
}

/** "GET /health" style entries, sorted, for asserting the route list. */
export function routeList(document: OpenAPIObject): string[] {
  const methods = ['get', 'post', 'put', 'patch', 'delete'];
  return Object.entries(document.paths)
    .flatMap(([path, item]) =>
      methods.filter((m) => (item as Record<string, unknown>)[m]).map((m) => `${m.toUpperCase()} ${path}`),
    )
    .sort();
}