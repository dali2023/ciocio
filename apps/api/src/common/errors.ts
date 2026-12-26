import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { QueryFailedError } from 'typeorm';

/** Erreur métier au format standard { code, message, details, traceId }. */
export class AppError extends HttpException {
  constructor(status: number, public code: string, message: string, public details?: unknown) { super({ code, message, details }, status); }
}
export const notFound = (what = 'Ressource') => new AppError(404, 'NOT_FOUND', `${what} introuvable.`);
export const bad = (code: string, message: string, details?: unknown) => new AppError(422, code, message, details);
export const conflict = (code: string, message: string, details?: unknown) => new AppError(409, code, message, details);
export const forbidden = (message = 'Accès refusé.') => new AppError(403, 'FORBIDDEN', message);

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private log = new Logger('Http');
  catch(e: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse();
    const req = host.switchToHttp().getRequest();
    const traceId = req.traceId ?? randomUUID();
    let status = 500, code = 'INTERNAL', message = 'Une erreur interne est survenue.', details: unknown;
    if (e instanceof AppError) { status = e.getStatus(); ({ code, details } = e); message = (e.getResponse() as any).message; }
    else if (e instanceof HttpException) {
      status = e.getStatus();
      const r = e.getResponse() as any;
      code = status === 400 ? 'VALIDATION' : status === 429 ? 'RATE_LIMITED' : `HTTP_${status}`;
      if (status === 429) message = 'Trop de tentatives. Réessayez dans un instant.';
      else if (Array.isArray(r?.message)) { message = 'Données invalides.'; details = r.message; }
      else message = r?.message ?? e.message;
    } else if (e instanceof QueryFailedError) {
      const pg = (e as any).driverError?.code;
      if (pg === '23505') { status = 409; code = 'DUPLICATE'; message = 'Cette valeur existe déjà.'; }
      else if (pg === '23503') { status = 409; code = 'REFERENCED'; message = 'Élément lié à d’autres données ou référence inexistante.'; }
      else if (pg === '22P02' || pg === '22008' || pg === '23514') { status = 400; code = 'VALIDATION'; message = 'Données invalides.'; }
    }
    if (status >= 500) this.log.error(JSON.stringify({ traceId, path: req.path, error: e?.message, stack: e?.stack }));
    if (res.headersSent) return res.end();
    res.status(status).json({ code, message, details, traceId });
  }
}
