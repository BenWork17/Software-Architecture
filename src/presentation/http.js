import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { AppError } from '../domain/loans.js';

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

async function readObject(request) {
  let size = 0;
  const chunks = [];

  for await (const chunk of request) {
    size += chunk.length;
    if (size <= 32768) chunks.push(chunk);
  }

  if (size > 32768) throw new AppError(413, 'Dữ liệu gửi lên vượt quá giới hạn.');

  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new AppError(400, 'Dữ liệu JSON không hợp lệ.');
  }
}

function rawResponse(response, status, contentType, body, extraHeaders = {}) {
  response.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  response.end(body);
}

function reportFilterFromSearchParams(searchParams) {
  return {
    from: searchParams.get('from') ?? '',
    to: searchParams.get('to') ?? '',
    category: searchParams.get('category') ?? 'all',
  };
}

export function createHttpHandler(service) {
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

        if (method === 'GET' && pathname === '/api/dashboard') {
          return json(response, 200, service.dashboard(user));
        }
        if (method === 'GET' && pathname === '/api/maintenance') {
          return json(response, 200, service.listMaintenance(user));
        }
        if (method === 'GET' && pathname === '/api/notifications') {
          const unreadOnly = ['1', 'true'].includes((searchParams.get('unreadOnly') ?? '').toLowerCase());
          return json(response, 200, service.listNotifications(user, { unreadOnly }));
        }
        if (method === 'GET' && pathname === '/api/reports') {
          const format = searchParams.get('format') ?? 'json';
          const result = service.generateReport(user, reportFilterFromSearchParams(searchParams), format);
          const headers = result.filename
            ? { 'Content-Disposition': `attachment; filename="${result.filename}"` }
            : {};
          return rawResponse(response, 200, result.contentType, result.body, headers);
        }
        if (method === 'GET' && pathname === '/api/reports/export.csv') {
          const result = service.generateReport(user, reportFilterFromSearchParams(searchParams), 'csv');
          return rawResponse(response, 200, result.contentType, result.body, {
            'Content-Disposition': `attachment; filename="${result.filename}"`,
          });
        }
        if (method === 'POST' && pathname === '/api/loans') {
          return json(response, 201, service.requestLoan(user, await readObject(request)));
        }
        if (method === 'POST' && pathname === '/api/loans/overdue-check') {
          return json(response, 200, service.checkOverdue(user));
        }
        if (method === 'POST' && pathname === '/api/loans/reminders/check') {
          return json(response, 200, service.checkReminders(user));
        }
        if (method === 'POST' && pathname === '/api/notifications/read') {
          return json(response, 200, service.markAllRead(user));
        }

        const singleReadPath = /^\/api\/notifications\/(\d+)\/read$/.exec(pathname);
        if (method === 'POST' && singleReadPath) {
          return json(response, 200, service.markNotificationRead(user, Number(singleReadPath[1])));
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
      const staticPath = /^\/(?:index\.html|styles\.css|app\.js|ui-kit\.js|assets\/[a-z0-9.-]+)$/i.test(path);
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
