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
//   thành công -> HTTP 2xx + dữ liệu JSON
//   thất bại   -> HTTP 4xx/5xx + { message, status, code }
const errorCodes = { 400: 'BAD_REQUEST', 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 413: 'PAYLOAD_TOO_LARGE', 500: 'INTERNAL_ERROR' };

function json(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  response.end(JSON.stringify(payload));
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

/** Vai trò dùng cho LoanService: quản trị viên được xem toàn hệ thống như thủ kho (chỉ đọc, do chuỗi phân quyền chặn ghi). */
function toLoanUser(account) {
  return { id: account.id, name: account.name, role: account.role === 'admin' ? 'staff' : account.role };
}

/**
 * @param service LoanService
 * @param auth    { facade: AuthFacade, chain: AuthHandler, accounts: AccountService } — nếu bỏ trống,
 *                server chạy chế độ demo (header X-Demo-Role) để tương thích bộ kiểm thử cũ.
 */
export function createHttpHandler(service, auth = null) {
  async function routeLoans(method, pathname, user, body) {
    if (method === 'GET' && pathname === '/api/dashboard') return [200, service.dashboard(user)];
    if (method === 'GET' && pathname === '/api/maintenance') return [200, service.listMaintenance(user)];
    if (method === 'POST' && pathname === '/api/loans') return [201, service.requestLoan(user, body())];
    if (method === 'POST' && pathname === '/api/loans/overdue-check') return [200, service.checkOverdue(user)];
    if (method === 'POST' && pathname === '/api/notifications/read') return [200, service.markAllRead(user)];

    const actionPath = /^\/api\/loans\/(\d+)\/actions$/.exec(pathname);
    if (method === 'POST' && actionPath) {
      const { action, ...rest } = body();
      return [200, service.changeLoan(user, Number(actionPath[1]), action, rest)];
    }
    const handoverPath = /^\/api\/loans\/(\d+)\/handover$/.exec(pathname);
    if (method === 'POST' && handoverPath) return [200, service.handoverLoan(user, Number(handoverPath[1]), body())];

    const returnPath = /^\/api\/loans\/(\d+)\/returns$/.exec(pathname);
    if (method === 'POST' && returnPath) return [200, service.returnLoanItems(user, Number(returnPath[1]), body())];

    const extensionPath = /^\/api\/loans\/(\d+)\/extensions$/.exec(pathname);
    if (method === 'POST' && extensionPath) return [201, service.requestExtension(user, Number(extensionPath[1]), body())];

    const reviewPath = /^\/api\/loans\/(\d+)\/extensions\/(\d+)\/review$/.exec(pathname);
    if (method === 'POST' && reviewPath) {
      return [200, service.reviewExtension(user, Number(reviewPath[1]), Number(reviewPath[2]), body())];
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
    try {
      const url = new URL(request.url, 'http://localhost');
      const { pathname } = url;
      const method = request.method;

      if (pathname.startsWith('/api/')) {
        const raw = method === 'POST' ? await readRaw(request) : '';
        let parsed;
        const body = () => (parsed ??= parseObject(raw));

        if (!auth) {
          const role = request.headers['x-demo-role'] ?? 'student';
          if (!['student', 'staff'].includes(role)) throw new AppError(400, 'Vai trò demo không hợp lệ.');
          const result = await routeLoans(method, pathname, service.getDemoUser(role), body);
          if (!result) throw new AppError(404, 'Không tìm thấy đường dẫn API.');
          return json(response, ...result);
        }

        // --- Các API công khai: đăng nhập / đăng xuất (qua Facade) ---
        if (method === 'POST' && pathname === '/api/auth/login') {
          const { username, password } = body();
          const { token, account } = await auth.facade.login(username, password);
          return json(response, 200, { user: account }, { 'Set-Cookie': sessionCookie(token, auth.facade.ttlSeconds) });
        }
        if (method === 'POST' && pathname === '/api/auth/logout') {
          await auth.facade.logout(readCookie(request, SESSION_COOKIE));
          return json(response, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
        }

        // --- Mọi API khác đi qua chuỗi Chain of Responsibility ---
        const context = { request, method, pathname, body: method === 'POST' && raw ? safeParse(raw) : null };
        await auth.chain.handle(context);

        const result = (await routeAccounts(method, pathname, context, body, url))
          ?? (await routeLoans(method, pathname, toLoanUser(context.account), body));
        if (!result) throw new AppError(404, 'Không tìm thấy đường dẫn API.');
        const [status, payload] = result;
        if (pathname === '/api/dashboard') payload.user = context.account.toPublic();
        return json(response, status, payload);
      }

      const path = pathname === '/' ? '/index.html' : pathname;
      const staticPath = /^\/(?:index\.html|styles\.css|app\.js|accounts\.js|assets\/[a-z0-9.-]+)$/i.test(path);
      if (!['GET', 'HEAD'].includes(method) || !staticPath || !Object.hasOwn(types, extname(path))) {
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
        const headers = error.status === 401 ? { 'Set-Cookie': sessionCookie('', 0) } : {};
        return json(response, error.status, { message: error.message, status: error.status, code: errorCodes[error.status] ?? 'ERROR' }, headers);
      }
      if (error.code === 'ENOENT') return fail(response, 404, 'Không tìm thấy tài nguyên.');
      console.error(error);
      return fail(response, 500, 'Có lỗi khi xử lý yêu cầu.');
    }
  };
}

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}
