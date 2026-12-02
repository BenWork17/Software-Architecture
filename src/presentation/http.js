import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { AppError } from '../domain/loans.js';
import { COMMANDS, createInventoryModule, QUERIES } from '../inventory/cqrs/index.js';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

function json(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

async function readObject(request, { allowEmpty = false } = {}) {
  let size = 0;
  const chunks = [];

  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 32768) chunks.push(chunk);
  }

  if (size > 32768) throw new AppError(413, 'Dữ liệu gửi lên vượt quá giới hạn.');
  if (size === 0 && allowEmpty) return {};

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new AppError(400, 'Dữ liệu JSON không hợp lệ.');
  }
}

export function createHttpHandler(service, inventoryModule) {
  const inventory = inventoryModule ?? createInventoryModule(service.repository, service.clock);

  return async (request, response) => {
    try {
      const parsedUrl = new URL(request.url, 'http://localhost');
      const pathname = parsedUrl.pathname;
      const searchParams = parsedUrl.searchParams;
      const method = request.method;

      if (pathname.startsWith('/api/')) {
        const role = request.headers['x-demo-role'] ?? 'student';
        if (!['student', 'staff'].includes(role)) throw new AppError(400, 'Vai trò demo không hợp lệ.');
        const user = service.getDemoUser(role);
        const context = { user };

        if (method === 'GET' && pathname === '/api/dashboard') {
          return json(response, 200, service.dashboard(user));
        }

        // --- Phân hệ Nam (CQRS: Query Side) ---
        if (method === 'GET' && pathname === '/api/catalog') {
          return json(
            response,
            200,
            inventory.queryBus.execute(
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
            )
          );
        }

        const catalogItemPath = /^\/api\/catalog\/([^/]+)$/.exec(pathname);
        if (method === 'GET' && catalogItemPath) {
          return json(
            response,
            200,
            inventory.queryBus.execute(
              QUERIES.GET_EQUIPMENT_DETAIL,
              { id: decodeURIComponent(catalogItemPath[1]) },
              context
            )
          );
        }

        const unitHistoryPath = /^\/api\/units\/([^/]+)\/history$/.exec(pathname);
        if (method === 'GET' && unitHistoryPath) {
          return json(
            response,
            200,
            inventory.queryBus.execute(
              QUERIES.GET_EQUIPMENT_UNIT_HISTORY,
              { unitRef: decodeURIComponent(unitHistoryPath[1]) },
              context
            )
          );
        }

        if (method === 'GET' && pathname === '/api/maintenance') {
          return json(
            response,
            200,
            inventory.queryBus.execute(
              QUERIES.LIST_MAINTENANCE_RECORDS,
              {
                status: searchParams.get('status') ?? 'all',
                q: searchParams.get('q') ?? '',
              },
              context
            )
          );
        }

        const maintenanceDetailPath = /^\/api\/maintenance\/(\d+)$/.exec(pathname);
        if (method === 'GET' && maintenanceDetailPath) {
          return json(
            response,
            200,
            inventory.queryBus.execute(
              QUERIES.GET_MAINTENANCE_DETAIL,
              { id: Number(maintenanceDetailPath[1]) },
              context
            )
          );
        }

        // --- Phân hệ Nam (CQRS: Command Side) ---
        if (method === 'POST' && pathname === '/api/catalog') {
          return json(
            response,
            201,
            inventory.commandBus.dispatch(COMMANDS.CREATE_EQUIPMENT, await readObject(request), context)
          );
        }

        if ((method === 'PATCH' || method === 'PUT') && catalogItemPath) {
          const body = await readObject(request);
          return json(
            response,
            200,
            inventory.commandBus.dispatch(
              COMMANDS.UPDATE_EQUIPMENT,
              { ...body, id: decodeURIComponent(catalogItemPath[1]) },
              context
            )
          );
        }

        const catalogPausePath = /^\/api\/catalog\/([^/]+)\/borrowing-status$/.exec(pathname);
        if (method === 'POST' && catalogPausePath) {
          const body = await readObject(request);
          return json(
            response,
            200,
            inventory.commandBus.dispatch(
              COMMANDS.SET_EQUIPMENT_BORROWING_STATUS,
              { ...body, id: decodeURIComponent(catalogPausePath[1]) },
              context
            )
          );
        }

        const catalogUnitsPath = /^\/api\/catalog\/([^/]+)\/units$/.exec(pathname);
        if (method === 'POST' && catalogUnitsPath) {
          const body = await readObject(request, { allowEmpty: true });
          return json(
            response,
            201,
            inventory.commandBus.dispatch(
              COMMANDS.ADD_EQUIPMENT_UNIT,
              { ...body, equipmentId: decodeURIComponent(catalogUnitsPath[1]) },
              context
            )
          );
        }

        const unitUpdatePath = /^\/api\/units\/([^/]+)$/.exec(pathname);
        if ((method === 'PATCH' || method === 'PUT') && unitUpdatePath) {
          const body = await readObject(request);
          return json(
            response,
            200,
            inventory.commandBus.dispatch(
              COMMANDS.UPDATE_EQUIPMENT_UNIT,
              { ...body, unitRef: decodeURIComponent(unitUpdatePath[1]) },
              context
            )
          );
        }

        if (method === 'POST' && pathname === '/api/maintenance') {
          return json(
            response,
            201,
            inventory.commandBus.dispatch(COMMANDS.CREATE_MAINTENANCE_TICKET, await readObject(request), context)
          );
        }

        const maintenanceStartPath = /^\/api\/maintenance\/(\d+)\/start$/.exec(pathname);
        if (method === 'POST' && maintenanceStartPath) {
          const body = await readObject(request, { allowEmpty: true });
          return json(
            response,
            200,
            inventory.commandBus.dispatch(
              COMMANDS.START_MAINTENANCE_TICKET,
              { ...body, id: Number(maintenanceStartPath[1]) },
              context
            )
          );
        }

        if ((method === 'PATCH' || method === 'PUT') && maintenanceDetailPath) {
          const body = await readObject(request);
          return json(
            response,
            200,
            inventory.commandBus.dispatch(
              COMMANDS.UPDATE_MAINTENANCE_PROGRESS,
              { ...body, id: Number(maintenanceDetailPath[1]) },
              context
            )
          );
        }

        const maintenanceCompletePath = /^\/api\/maintenance\/(\d+)\/complete$/.exec(pathname);
        if (method === 'POST' && maintenanceCompletePath) {
          const body = await readObject(request);
          return json(
            response,
            200,
            inventory.commandBus.dispatch(
              COMMANDS.COMPLETE_MAINTENANCE,
              { ...body, id: Number(maintenanceCompletePath[1]) },
              context
            )
          );
        }

        // --- Phân hệ Phiếu mượn, Bàn giao, Gia hạn, Nhận trả & Thông báo ---
        if (method === 'POST' && pathname === '/api/loans') {
          return json(response, 201, service.requestLoan(user, await readObject(request)));
        }
        if (method === 'POST' && pathname === '/api/loans/overdue-check') {
          return json(response, 200, service.checkOverdue(user));
        }
        if (method === 'POST' && pathname === '/api/notifications/read') {
          return json(response, 200, service.markAllRead(user));
        }

        const detailPath = /^\/api\/loans\/(\d+)$/.exec(pathname);
        if (method === 'GET' && detailPath) {
          return json(response, 200, service.getLoan(user, Number(detailPath[1])));
        }

        const actionPath = /^\/api\/loans\/(\d+)\/actions$/.exec(pathname);
        if (method === 'POST' && actionPath) {
          const { action, ...rest } = await readObject(request);
          return json(response, 200, service.changeLoan(user, Number(actionPath[1]), action, rest));
        }

        const handoverPath = /^\/api\/loans\/(\d+)\/handover$/.exec(pathname);
        if (method === 'POST' && handoverPath) {
          return json(response, 200, service.handoverLoan(user, Number(handoverPath[1]), await readObject(request)));
        }

        const returnPath = /^\/api\/loans\/(\d+)\/returns$/.exec(pathname);
        if (method === 'POST' && returnPath) {
          return json(response, 200, service.returnLoanItems(user, Number(returnPath[1]), await readObject(request)));
        }

        const extensionPath = /^\/api\/loans\/(\d+)\/extensions$/.exec(pathname);
        if (method === 'POST' && extensionPath) {
          return json(response, 201, service.requestExtension(user, Number(extensionPath[1]), await readObject(request)));
        }

        const extensionReviewPath = /^\/api\/loans\/(\d+)\/extensions\/(\d+)\/review$/.exec(pathname);
        if (method === 'POST' && extensionReviewPath) {
          return json(
            response,
            200,
            service.reviewExtension(
              user,
              Number(extensionReviewPath[1]),
              Number(extensionReviewPath[2]),
              await readObject(request)
            )
          );
        }

        throw new AppError(404, 'Không tìm thấy đường dẫn API.');
      }

      const path = pathname === '/' ? '/index.html' : pathname;
      const staticPath = /^\/(?:index\.html|styles\.css|app\.js|assets\/[a-z0-9.-]+)$/i.test(path);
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
      if (error instanceof AppError) return json(response, error.status, { message: error.message });
      if (error.code === 'ENOENT') return json(response, 404, { message: 'Không tìm thấy tài nguyên.' });
      console.error(error);
      return json(response, 500, { message: 'Có lỗi khi xử lý yêu cầu.' });
    }
  };
}
