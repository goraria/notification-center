export class ServiceError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 500,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
