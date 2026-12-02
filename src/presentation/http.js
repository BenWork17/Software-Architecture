import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { SESSION_COOKIE } from '../application/auth-facade.js';
import { AppError } from '../domain/loans.js';
import { COMMANDS, createInventoryModule, QUERIES } from '../inventory/cqrs/index.js';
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

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return null; }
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
 * @param service         LoanService (Facade)
 * @param auth            { facade: AuthFacade, chain: AuthHandler, accounts: AccountService } — nếu bỏ trống,
 *                        server chạy chế độ demo (header X-Demo-Role) để tương thích bộ kiểm thử cũ.
 * @param inventoryModule Phân hệ CQRS quản lý danh mục, tồn kho và bảo trì (Nam).
 */
export function createHttpHandler(service, auth = null, inventoryModule = null) {
  let resolvedAuth = auth;
  let resolvedInventory = inventoryModule;
  if (auth && typeof auth === 'object' && 'commandBus' in auth && 'queryBus' in auth) {
    resolvedInventory = auth;
    resolvedAuth = null;
  }
  const inventory = resolvedInventory ?? createInventoryModule(service.repository, service.clock);

  async function routeInventory(method, pathname, user, body, optionalBody, url) {
    const context = { user };
    const searchParams = url.searchParams;

    // --- CQRS: Query Side ---
    if (method === 'GET' && pathname === '/api/catalog') {
      return [
        200,
        await inventory.queryBus.execute(
          QUERIES.SEARCH_CATALOG,
          {
            q: searchParams.get('q') ?? '',
            category: searchParams.get('category') ?? 'all',
            unitStatus: searchParams.get('unitStatus') ?? 'all',
            availability: searchParams.get('availability') ?? 'all',
            page: searchParams.get('page') ?? 1,
            pageSize: searchParams.get('pageSize') ?? 4,
          },
          context
        ),
      ];
    }

    const catalogItemPath = /^\/api\/catalog\/([^/]+)$/.exec(pathname);
    if (method === 'GET' && catalogItemPath) {
      return [
        200,
        await inventory.queryBus.execute(
          QUERIES.GET_EQUIPMENT_DETAIL,
          { id: decodeURIComponent(catalogItemPath[1]) },
          context
        ),
      ];
    }

    const unitHistoryPath = /^\/api\/units\/([^/]+)\/history$/.exec(pathname);
    if (method === 'GET' && unitHistoryPath) {
      return [
        200,
        await inventory.queryBus.execute(
          QUERIES.GET_EQUIPMENT_UNIT_HISTORY,
          { unitRef: decodeURIComponent(unitHistoryPath[1]) },
          context
        ),
      ];
    }

    if (method === 'GET' && pathname === '/api/maintenance') {
      return [
        200,
        await inventory.queryBus.execute(
          QUERIES.LIST_MAINTENANCE_RECORDS,
          {
            status: searchParams.get('status') ?? 'all',
            q: searchParams.get('q') ?? '',
          },
          context
        ),
      ];
    }

    const maintenanceDetailPath = /^\/api\/maintenance\/(\d+)$/.exec(pathname);
    if (method === 'GET' && maintenanceDetailPath) {
      return [
        200,
        await inventory.queryBus.execute(
          QUERIES.GET_MAINTENANCE_DETAIL,
          { id: Number(maintenanceDetailPath[1]) },
          context
        ),
      ];
    }

    // --- CQRS: Command Side ---
    if (method === 'POST' && pathname === '/api/catalog') {
      return [201, await inventory.commandBus.dispatch(COMMANDS.CREATE_EQUIPMENT, body(), context)];
    }

    if ((method === 'PATCH' || method === 'PUT') && catalogItemPath) {
      return [
        200,
        await inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT,
          { ...body(), id: decodeURIComponent(catalogItemPath[1]) },
          context
        ),
      ];
    }

    const catalogPausePath = /^\/api\/catalog\/([^/]+)\/borrowing-status$/.exec(pathname);
    if (method === 'POST' && catalogPausePath) {
      return [
        200,
        await inventory.commandBus.dispatch(
          COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
          { ...body(), id: decodeURIComponent(catalogPausePath[1]) },
          context
        ),
      ];
    }

    const catalogUnitsPath = /^\/api\/catalog\/([^/]+)\/units$/.exec(pathname);
    if (method === 'POST' && catalogUnitsPath) {
      return [
        201,
        await inventory.commandBus.dispatch(
          COMMANDS.ADD_EQUIPMENT_UNIT,
          { ...optionalBody(), equipmentId: decodeURIComponent(catalogUnitsPath[1]) },
          context
        ),
      ];
    }

    const unitUpdatePath = /^\/api\/units\/([^/]+)$/.exec(pathname);
    if ((method === 'PATCH' || method === 'PUT') && unitUpdatePath) {
      return [
        200,
        await inventory.commandBus.dispatch(
          COMMANDS.UPDATE_EQUIPMENT_UNIT,
          { ...body(), unitRef: decodeURIComponent(unitUpdatePath[1]) },
          context
        ),
      ];
    }

    if (method === 'POST' && pathname === '/api/maintenance') {
      return [201, await inventory.commandBus.dispatch(COMMANDS.CREATE_MAINTENANCE_TICKET, body(), context)];
    }

    const maintenanceStartPath = /^\/api\/maintenance\/(\d+)\/start$/.exec(pathname);
    if (method === 'POST' && maintenanceStartPath) {
      return [
        200,
        await inventory.commandBus.dispatch(
          COMMANDS.START_MAINTENANCE_TICKET,
          { ...optionalBody(), id: Number(maintenanceStartPath[1]) },
          context
        ),
      ];
    }

    if ((method === 'PATCH' || method === 'PUT') && maintenanceDetailPath) {
      return [
        200,
        await inventory.commandBus.dispatch(
          COMMANDS.UPDATE_MAINTENANCE_PROGRESS,
          { ...body(), id: Number(maintenanceDetailPath[1]) },
          context
        ),
      ];
    }

    const maintenanceCompletePath = /^\/api\/maintenance\/(\d+)\/complete$/.exec(pathname);
    if (method === 'POST' && maintenanceCompletePath) {
      return [
        200,
        await inventory.commandBus.dispatch(
          COMMANDS.COMPLETE_MAINTENANCE,
          { ...body(), id: Number(maintenanceCompletePath[1]) },
          context
        ),
      ];
    }

    return null;
  }

  async function routeLoans(method, pathname, user, body, url) {
    const { searchParams } = url;

    if (method === 'GET' && pathname === '/api/dashboard') return [200, await service.dashboard(user)];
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
    if (method === 'GET' && pathname === '/api/accounts') return [200, await resolvedAuth.accounts.search(url.searchParams.get('q') ?? '')];
    if (method === 'POST' && pathname === '/api/accounts') return [201, await resolvedAuth.accounts.create(actor, body())];

    const match = /^\/api\/accounts\/([^/]+)\/(role|lock|unlock)$/.exec(pathname);
    if (method === 'POST' && match) {
      const id = decodeURIComponent(match[1]);
      if (match[2] === 'role') return [200, await resolvedAuth.accounts.changeRole(actor, id, body().role)];
      if (match[2] === 'lock') return [200, await resolvedAuth.accounts.lock(actor, id)];
      return [200, await resolvedAuth.accounts.unlock(actor, id)];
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
        const hasBody = method === 'POST' || method === 'PATCH' || method === 'PUT';
        const raw = hasBody ? await readRaw(request) : '';
        let parsed;
        const body = () => (parsed ??= parseObject(raw));
        const optionalBody = () => (raw === '' ? {} : body());

        if (!resolvedAuth) {
          const role = request.headers['x-demo-role'] ?? 'student';
          if (!['student', 'staff'].includes(role)) throw new AppError(400, 'Vai trò demo không hợp lệ.');
          const demoUser = await service.getDemoUser(role);
          currentUserId = demoUser?.id ?? role;
          const result = (await routeInventory(method, pathname, demoUser, body, optionalBody, url))
            ?? (await routeLoans(method, pathname, demoUser, body, url));
          if (!result) throw new AppError(404, 'Không tìm thấy đường dẫn API.');
          logDebugHttp(method, pathname, statusOfResult(result), startedAt, currentUserId);
          return sendRouteResult(response, result);
        }

        // --- Các API công khai: đăng nhập / đăng xuất (qua AuthFacade) ---
        if (method === 'POST' && pathname === '/api/auth/login') {
          const { username, password } = body();
          const { token, account } = await resolvedAuth.facade.login(username, password);
          currentUserId = account.id;
          logDebugHttp(method, pathname, 200, startedAt, currentUserId);
          return json(response, 200, { user: account }, { 'Set-Cookie': sessionCookie(token, resolvedAuth.facade.ttlSeconds) });
        }
        if (method === 'POST' && pathname === '/api/auth/logout') {
          await resolvedAuth.facade.logout(readCookie(request, SESSION_COOKIE));
          logDebugHttp(method, pathname, 200, startedAt, currentUserId);
          return json(response, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
        }

        // --- Mọi API khác đi qua chuỗi Chain of Responsibility ---
        const context = { request, method, pathname, body: hasBody && raw ? safeParse(raw) : null };
        await resolvedAuth.chain.handle(context);
        currentUserId = context.account.id;

        const actorUser = context.account.toPublic();
        const result = (await routeAccounts(method, pathname, context, body, url))
          ?? (await routeInventory(method, pathname, actorUser, body, optionalBody, url))
          ?? (await routeLoans(method, pathname, actorUser, body, url));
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
