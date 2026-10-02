export interface Middleware {
  onRequest?: (context: { request: Request }) => Request | Promise<Request>;
  onResponse?: (context: { request: Request; response: Response }) => Response | Promise<Response>;
}

export interface RequestOptions {
  params?: {
    path?: Record<string, string | number>;
    query?: Record<string, string | number | boolean | null | undefined>;
  };
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface ApiResult<TData = unknown, TError = unknown> {
  data?: TData | undefined;
  error?: TError | undefined;
  response: Response;
}

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

type PathParamsOf<Op> = Op extends { parameters: { path?: infer P } } ? Exclude<P, undefined> : never;
type QueryParamsOf<Op> = Op extends { parameters: { query?: infer Q } } ? Exclude<Q, undefined> : never;
type JsonRequestBodyOf<Op> = Op extends {
  requestBody: { content: { 'application/json': infer B } };
}
  ? B
  : never;

type SuccessDataOf<Op> = Op extends { responses: infer R }
  ? {
      [K in keyof R]: K extends 200 | 201 | 202 | 204
        ? R[K] extends { content: { 'application/json': infer D } }
          ? D
          : unknown
        : never;
    }[keyof R]
  : unknown;

type OperationOptions<Op> = ([PathParamsOf<Op>] extends [never]
  ? { path?: Record<string, string | number> }
  : { path: PathParamsOf<Op> }) &
  ([QueryParamsOf<Op>] extends [never]
    ? { query?: Record<string, string | number | boolean | null | undefined> }
    : { query?: QueryParamsOf<Op> }) extends infer Params
  ? ([JsonRequestBodyOf<Op>] extends [never]
      ? {
          params?: Params;
          body?: unknown;
          headers?: Record<string, string>;
          signal?: AbortSignal;
        }
      : {
          params?: Params;
          body: JsonRequestBodyOf<Op>;
          headers?: Record<string, string>;
          signal?: AbortSignal;
        })
  : never;

type PathsWithMethod<Paths, M extends HttpMethod> = {
  [P in keyof Paths]: Paths[P] extends Record<M, infer Op>
    ? [Op] extends [never]
      ? never
      : Op extends undefined
      ? never
      : P
    : never;
}[keyof Paths] &
  string;

function buildUrl(
  baseUrl: string,
  pathTemplate: string,
  params?: RequestOptions['params']
): string {
  let resolvedPath = pathTemplate;
  if (params?.path) {
    for (const [k, v] of Object.entries(params.path)) {
      resolvedPath = resolvedPath.replace(`{${k}}`, encodeURIComponent(String(v)));
    }
  }

  const queryParts: string[] = [];
  if (params?.query) {
    for (const [k, v] of Object.entries(params.query)) {
      if (v !== undefined && v !== null) {
        queryParts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
      }
    }
  }

  const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `${baseUrl}${resolvedPath}${qs}`;
}

export function createTypedClient<Paths extends object>(config: { baseUrl?: string } = {}) {
  const baseUrl = (config.baseUrl ?? '').replace(/\/$/, '');
  const middlewares: Middleware[] = [];

  async function execute<TData>(
    method: Uppercase<HttpMethod>,
    path: string,
    options?: RequestOptions
  ): Promise<ApiResult<TData>> {
    const url = buildUrl(baseUrl, path, options?.params);
    const headers = new Headers(options?.headers);

    let bodyInit: BodyInit | undefined;
    if (options?.body !== undefined) {
      if (options.body instanceof FormData || typeof options.body === 'string') {
        bodyInit = options.body;
      } else {
        if (!headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
        bodyInit = JSON.stringify(options.body);
      }
    }

    const init: RequestInit = {
      method,
      headers,
    };
    if (bodyInit !== undefined) {
      init.body = bodyInit;
    }
    if (options?.signal !== undefined) {
      init.signal = options.signal;
    }

    let request = new Request(url, init);
    for (const mw of middlewares) {
      if (mw.onRequest) {
        request = await mw.onRequest({ request });
      }
    }

    let response = await fetch(request);
    for (const mw of middlewares) {
      if (mw.onResponse) {
        response = await mw.onResponse({ request, response });
      }
    }

    const contentType = response.headers.get('content-type') ?? '';
    let parsedBody: unknown = undefined;
    if (response.status !== 204) {
      if (contentType.includes('application/json')) {
        try {
          parsedBody = await response.json();
        } catch {
          parsedBody = undefined;
        }
      } else {
        try {
          parsedBody = await response.text();
        } catch {
          parsedBody = undefined;
        }
      }
    }

    if (response.ok) {
      return { data: parsedBody as TData, response };
    }
    return { error: parsedBody, response };
  }

  return {
    use(mw: Middleware) {
      middlewares.push(mw);
    },
    GET<P extends PathsWithMethod<Paths, 'get'>>(
      path: P,
      options?: OperationOptions<Paths[P] extends { get: infer Op } ? Op : never>
    ) {
      type Op = Paths[P] extends { get: infer O } ? O : never;
      return execute<SuccessDataOf<Op>>('GET', path, options as RequestOptions | undefined);
    },
    POST<P extends PathsWithMethod<Paths, 'post'>>(
      path: P,
      options?: OperationOptions<Paths[P] extends { post: infer Op } ? Op : never>
    ) {
      type Op = Paths[P] extends { post: infer O } ? O : never;
      return execute<SuccessDataOf<Op>>('POST', path, options as RequestOptions | undefined);
    },
    PUT<P extends PathsWithMethod<Paths, 'put'>>(
      path: P,
      options?: OperationOptions<Paths[P] extends { put: infer Op } ? Op : never>
    ) {
      type Op = Paths[P] extends { put: infer O } ? O : never;
      return execute<SuccessDataOf<Op>>('PUT', path, options as RequestOptions | undefined);
    },
    PATCH<P extends PathsWithMethod<Paths, 'patch'>>(
      path: P,
      options?: OperationOptions<Paths[P] extends { patch: infer Op } ? Op : never>
    ) {
      type Op = Paths[P] extends { patch: infer O } ? O : never;
      return execute<SuccessDataOf<Op>>('PATCH', path, options as RequestOptions | undefined);
    },
    DELETE<P extends PathsWithMethod<Paths, 'delete'>>(
      path: P,
      options?: OperationOptions<Paths[P] extends { delete: infer Op } ? Op : never>
    ) {
      type Op = Paths[P] extends { delete: infer O } ? O : never;
      return execute<SuccessDataOf<Op>>('DELETE', path, options as RequestOptions | undefined);
    },
    async fetchRaw(path: string, init?: RequestInit): Promise<Response> {
      const url = buildUrl(baseUrl, path);
      let request = new Request(url, init);
      for (const mw of middlewares) {
        if (mw.onRequest) {
          request = await mw.onRequest({ request });
        }
      }
      let response = await fetch(request);
      for (const mw of middlewares) {
        if (mw.onResponse) {
          response = await mw.onResponse({ request, response });
        }
      }
      return response;
    },
  };
}
