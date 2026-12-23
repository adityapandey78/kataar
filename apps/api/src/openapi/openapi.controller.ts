import { Controller, Get, Header } from '@nestjs/common';
import { OPENAPI_DOCUMENT } from '@/openapi/document.js';

@Controller('v1/openapi.json')
export class OpenApiController {
  /** For anyone: it says nothing about any organization. */
  @Get()
  @Header('cache-control', 'public, max-age=300')
  read(): typeof OPENAPI_DOCUMENT {
    return OPENAPI_DOCUMENT;
  }
}
