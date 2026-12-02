import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { AppError } from '../domain/loans.js';
import { SESSION_COOKIE } from '../application/auth-facade.js';
import { readCookie } from './auth-middleware.js';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

// Cấu trúc phản hồi API thống nhất:
//   thành công -> HTTP 2xx + dữ liệu JSON (hoặc raw CSV cho export)
//   thất bại   -> HTTP 4xx/5xx + { message, status, code }
const errorCodes = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  500: 'INTERNAL_ERROR',
};

const STATIC_PATH_PATTERN =
  /^\/(?:index\.html|styles\.css|app\.js|bao-workflows\.js|ui-kit\.js|accounts\.js|assets\/[a-z0-9.-]+)$/i;

function isDebugEnabled() {
  return process.env.DEBUG === '1' || process.env.DEBUG === 'true';
}

function logDebugHttp(method, pathname, status, startedAt, userId = '-') {
  if (!isDebugEnabled()) return;
  const elapsedMs = Date.now() - startedAt;
  console.log(`[HTTP] ${method} ${pathname} -> ${status} (${elapsedMs}ms) user=${userId}`);
}

function json(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(payload));
}

function rawResponse(response, status, contentType, body, extraHeaders = {}) {
  response.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  response.end(body);
}

function fail(response, status, message) {
  return json(response, status, { message, status, code: errorCodes[status] ?? 'ERROR' });
}

async function readRaw(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 32768) chunks.push(chunk);
  }
  if (size > 32768) throw new AppError(413, 'Dữ liệu gửi lên vượt quá giới hạn.');
  return Buffer.concat(chunks).toString('utf8');
}

function parseObject(raw) {
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new AppError(400, 'Dữ liệu JSON không hợp lệ.');
  }
}

function sessionCookie(token, maxAge) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

function reportFilterFromSearchParams(searchParams) {
  return {
    from: searchParams.get('from') ?? '',
    to: searchParams.get('to') ?? '',
    category: searchParams.get('category') ?? 'all',
  };
}

function sendRouteResult(response, result) {
  if (result?.raw) {
    return rawResponse(response, result.status, result.contentType, result.body, result.headers);
  }
  return json(response, ...result);
}

function statusOfResult(result) {
  return result?.raw ? result.status : result[0];
}

/**
 * Controller HTTP thống nhất:
 * @param service LoanService (Facade)
 * @param auth    { facade: AuthFacade, chain: AuthHandler, accounts: AccountService } — nếu bỏ trống,
 *                server chạy chế độ demo (header X-Demo-Role) để tương thích bộ kiểm thử cũ.
 */
export function createHttpHandler(service, auth = null) {
  async function routeLoans(method, pathname, user, body, url) {
    const { searchParams } = url;

    if (method === 'GET' && pathname === '/api/dashboard') return [200, await service.dashboard(user)];
    if (method === 'GET' && pathname === '/api/maintenance') return [200, await service.listMaintenance(user)];
    if (method === 'GET' && pathname === '/api/notifications') {
      const unreadOnly = ['1', 'true'].includes((searchParams.get('unreadOnly') ?? '').toLowerCase());
      return [200, await service.listNotifications(user, { unreadOnly })];
    }
    if (method === 'GET' && pathname === '/api/reports') {
      const format = searchParams.get('format') ?? 'json';
      const result = await service.generateReport(user, reportFilterFromSearchParams(searchParams), format);
      const headers = result.filename
        ? { 'Content-Disposition': `attachment; filename="${result.filename}"` }
        : {};
      return { raw: true, status: 200, contentType: result.contentType, body: result.body, headers };
    }
    if (method === 'GET' && pathname === '/api/reports/export.csv') {
      const result = await service.generateReport(user, reportFilterFromSearchParams(searchParams), 'csv');
      return {
        raw: true,
        status: 200,
        contentType: result.contentType,
        body: result.body,
        headers: { 'Content-Disposition': `attachment; filename="${result.filename}"` },
      };
    }

    if (method === 'POST' && pathname === '/api/loans') return [201, await service.requestLoan(user, body())];
    if (method === 'POST' && pathname === '/api/loans/overdue-check') return [200, await service.checkOverdue(user)];
    if (method === 'POST' && pathname === '/api/loans/reminders/check') return [200, await service.checkReminders(user)];
    if (method === 'POST' && pathname === '/api/notifications/read') return [200, await service.markAllRead(user)];

    const singleReadPath = /^\/api\/notifications\/(\d+)\/read$/.exec(pathname);
    if (method === 'POST' && singleReadPath) {
      return [200, await service.markNotificationRead(user, Number(singleReadPath[1]))];
    }

    const detailPath = /^\/api\/loans\/(\d+)$/.exec(pathname);
    if (method === 'GET' && detailPath) return [200, await service.getLoan(user, Number(detailPath[1]))];

    const actionPath = /^\/api\/loans\/(\d+)\/actions$/.exec(pathname);
    if (method === 'POST' && actionPath) {
      const { action, ...rest } = body();
      return [200, await service.changeLoan(user, Number(actionPath[1]), action, rest)];
    }

    const handoverPath = /^\/api\/loans\/(\d+)\/handover$/.exec(pathname);
    if (method === 'POST' && handoverPath) return [200, await service.handoverLoan(user, Number(handoverPath[1]), body())];

    const returnPath = /^\/api\/loans\/(\d+)\/returns$/.exec(pathname);
    if (method === 'POST' && returnPath) return [200, await service.returnLoanItems(user, Number(returnPath[1]), body())];

    const extensionPath = /^\/api\/loans\/(\d+)\/extensions$/.exec(pathname);
    if (method === 'POST' && extensionPath) return [201, await service.requestExtension(user, Number(extensionPath[1]), body())];

    const reviewPath = /^\/api\/loans\/(\d+)\/extensions\/(\d+)\/review$/.exec(pathname);
    if (method === 'POST' && reviewPath) {
      return [200, await service.reviewExtension(user, Number(reviewPath[1]), Number(reviewPath[2]), body())];
    }
    return null;
  }

  async function routeAccounts(method, pathname, context, body, url) {
    const actor = context.account;
    if (method === 'GET' && pathname === '/api/auth/me') return [200, { user: actor.toPublic() }];
    if (method === 'GET' && pathname === '/api/accounts') return [200, await auth.accounts.search(url.searchParams.get('q') ?? '')];
    if (method === 'POST' && pathname === '/api/accounts') return [201, await auth.accounts.create(actor, body())];

    const match = /^\/api\/accounts\/([^/]+)\/(role|lock|unlock)$/.exec(pathname);
    if (method === 'POST' && match) {
      const id = decodeURIComponent(match[1]);
      if (match[2] === 'role') return [200, await auth.accounts.changeRole(actor, id, body().role)];
      if (match[2] === 'lock') return [200, await auth.accounts.lock(actor, id)];
      return [200, await auth.accounts.unlock(actor, id)];
    }
    return null;
  }

  return async (request, response) => {
    const startedAt = Date.now();
    const url = new URL(request.url, 'http://localhost');
    const { pathname } = url;
    const method = request.method;
    let currentUserId = '-';

    try {
      if (pathname.startsWith('/api/')) {
        const raw = method === 'POST' ? await readRaw(request) : '';
        let parsed;
        const body = () => (parsed ??= parseObject(raw));

        if (!auth) {
          const role = request.headers['x-demo-role'] ?? 'student';
          if (!['student', 'staff'].includes(role)) throw new AppError(400, 'Vai trò demo không hợp lệ.');
          const demoUser = await service.getDemoUser(role);
          currentUserId = demoUser?.id ?? role;
          const result = await routeLoans(method, pathname, demoUser, body, url);
          if (!result) throw new AppError(404, 'Không tìm thấy đường dẫn API.');
          logDebugHttp(method, pathname, statusOfResult(result), startedAt, currentUserId);
          return sendRouteResult(response, result);
        }

        // --- Các API công khai: đăng nhập / đăng xuất (qua AuthFacade) ---
        if (method === 'POST' && pathname === '/api/auth/login') {
          const { username, password } = body();
          const { token, account } = await auth.facade.login(username, password);
          currentUserId = account.id;
          logDebugHttp(method, pathname, 200, startedAt, currentUserId);
          return json(response, 200, { user: account }, { 'Set-Cookie': sessionCookie(token, auth.facade.ttlSeconds) });
        }
        if (method === 'POST' && pathname === '/api/auth/logout') {
          await auth.facade.logout(readCookie(request, SESSION_COOKIE));
          logDebugHttp(method, pathname, 200, startedAt, currentUserId);
          return json(response, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
        }

        // --- Mọi API khác đi qua chuỗi Chain of Responsibility ---
        const context = { request, method, pathname, body: method === 'POST' && raw ? safeParse(raw) : null };
        await auth.chain.handle(context);
        currentUserId = context.account.id;

        const result = (await routeAccounts(method, pathname, context, body, url))
          ?? (await routeLoans(method, pathname, context.account.toPublic(), body, url));
        if (!result) throw new AppError(404, 'Không tìm thấy đường dẫn API.');
        logDebugHttp(method, pathname, statusOfResult(result), startedAt, currentUserId);
        return sendRouteResult(response, result);
      }

      const path = pathname === '/' ? '/index.html' : pathname;
      if (!['GET', 'HEAD'].includes(method) || !STATIC_PATH_PATTERN.test(path) || !Object.hasOwn(types, extname(path))) {
        throw new AppError(404, 'Không tìm thấy trang.');
      }

      const contents = await readFile(new URL(`../../web${path}`, import.meta.url));
      response.writeHead(200, {
        'Content-Type': types[extname(path)],
        'Content-Length': contents.length,
      });
      response.end(method === 'HEAD' ? undefined : contents);
    } catch (error) {
      if (error instanceof AppError) {
        logDebugHttp(method, pathname, error.status, startedAt, currentUserId);
        const headers = error.status === 401 ? { 'Set-Cookie': sessionCookie('', 0) } : {};
        return json(
          response,
          error.status,
          { message: error.message, status: error.status, code: errorCodes[error.status] ?? 'ERROR' },
          headers
        );
      }
      if (error.code === 'ENOENT') return fail(response, 404, 'Không tìm thấy tài nguyên.');
      console.error(`[HTTP 500] ${method} ${pathname} (user=${currentUserId}):`, error);
      return fail(response, 500, 'Có lỗi khi xử lý yêu cầu.');
    }
  };
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}
