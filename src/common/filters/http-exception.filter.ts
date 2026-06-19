import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

interface ValidationErrorDetail {
  field?: string;
  messages: string[];
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let errors: ValidationErrorDetail[] | null = null;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exResponse = exception.getResponse();

      if (typeof exResponse === 'string') {
        message = exResponse;
      } else if (typeof exResponse === 'object') {
        const obj = exResponse as any;

        if (Array.isArray(obj.message)) {
          const isValidation = obj.message.some(
            (m: any) => typeof m === 'object' && m.constraints,
          );

          if (isValidation) {
            status = HttpStatus.UNPROCESSABLE_ENTITY;
            message = 'Validation failed';
            errors = this.flattenValidationErrors(obj.message);
          } else {
            const hasFieldMessages = obj.message.some((m: string) =>
              /^\w+\s+/.test(m),
            );
            if (hasFieldMessages && status === HttpStatus.BAD_REQUEST) {
              status = HttpStatus.UNPROCESSABLE_ENTITY;
              message = 'Validation failed';
              errors = this.groupStringErrors(obj.message);
            } else {
              message = obj.message.join(', ');
            }
          }
        } else {
          message = obj.message || exception.message;
          if (obj.errors) {
            errors = Array.isArray(obj.errors)
              ? [{ messages: obj.errors.map((e: string) => String(e)) }]
              : [{ messages: [String(obj.errors)] }];
          }
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    response.status(status).json({
      success: false,
      message,
      errors,
    });
  }

  private flattenValidationErrors(errors: any[]): ValidationErrorDetail[] {
    const grouped: Record<string, string[]> = {};

    const flatten = (errs: any[], parentPath?: string) => {
      for (const err of errs) {
        const field = parentPath
          ? `${parentPath}.${err.property}`
          : err.property;
        if (err.constraints) {
          if (!grouped[field]) {
            grouped[field] = [];
          }
          grouped[field].push(
            ...(Object.values(err.constraints) as string[]),
          );
        }
        if (err.children?.length) {
          flatten(err.children, field);
        }
      }
    };

    flatten(errors);
    return Object.entries(grouped).map(([field, messages]) => ({
      field,
      messages,
    }));
  }

  private groupStringErrors(messages: string[]): ValidationErrorDetail[] {
    const grouped: Record<string, string[]> = {};

    for (const msg of messages) {
      const match = msg.match(/^(\w+)\s+(.+)$/);
      if (match) {
        const [, field, errorMsg] = match;
        if (!grouped[field]) grouped[field] = [];
        grouped[field].push(errorMsg);
      } else {
        if (!grouped['_general']) grouped['_general'] = [];
        grouped['_general'].push(msg);
      }
    }

    return Object.entries(grouped)
      .filter(([field]) => field !== '_general')
      .map(([field, msgs]) => ({ field, messages: msgs }));
  }
}
