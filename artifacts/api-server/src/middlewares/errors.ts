import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export function notFound(req: Request, res: Response): void {
  res.status(404).type("application/problem+json").json({
    type: "https://meduha.app/problems/not-found",
    title: "Маршрут не найден",
    status: 404,
    requestId: req.id,
  });
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ZodError) {
    res.status(400).type("application/problem+json").json({
      type: "https://meduha.app/problems/validation",
      title: "Некорректные данные",
      status: 400,
      detail: error.issues.map((issue) => issue.message).join("; "),
      requestId: req.id,
    });
    return;
  }

  req.log.error({ err: error }, "Unhandled API error");
  res.status(500).type("application/problem+json").json({
    type: "https://meduha.app/problems/internal",
    title: "Внутренняя ошибка сервера",
    status: 500,
    requestId: req.id,
  });
}