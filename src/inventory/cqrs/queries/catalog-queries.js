import { AppError } from '../../../domain/errors.js';
import { normalizeSearchText, VALID_CATEGORIES } from '../../domain/catalog-rules.js';
import { UNIT_STATUS_SET } from '../../domain/unit-lifecycle.js';
import { QUERIES } from '../bus.js';

const AVAILABILITY_FILTERS = new Set(['all', 'available', 'unavailable', 'paused']);

function parsePositiveInt(raw, fallback, { min = 1, max = 100 } = {}) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function registerCatalogQueries(queryBus, repository) {
  queryBus.register(QUERIES.SEARCH_CATALOG, async (params = {}) => {
    const rawQuery = normalizeSearchText(params.q);
    const category = params.category && params.category !== 'all' ? String(params.category).trim() : 'all';
    const unitStatus = params.unitStatus && params.unitStatus !== 'all' ? String(params.unitStatus).trim() : 'all';
    const availability = params.availability && params.availability !== 'all'
      ? String(params.availability).trim()
      : 'all';

    if (category !== 'all' && !VALID_CATEGORIES.has(category)) {
      throw new AppError(400, 'Bộ lọc nhóm thiết bị không hợp lệ.');
    }
    if (unitStatus !== 'all' && !UNIT_STATUS_SET.has(unitStatus)) {
      throw new AppError(400, 'Bộ lọc tình trạng thiết bị không hợp lệ.');
    }
    if (!AVAILABILITY_FILTERS.has(availability)) {
      throw new AppError(400, 'Bộ lọc khả dụng không hợp lệ.');
    }

    const allEquipment = await repository.listEquipment();
    const unitsByEquipment = await repository.listUnitsByEquipmentIds(allEquipment.map((item) => item.id));

    const summary = {
      totalCatalogs: allEquipment.length,
      totalUnits: allEquipment.reduce((sum, item) => sum + item.totalUnits, 0),
      availableUnits: allEquipment.reduce((sum, item) => sum + item.available, 0),
      maintenanceUnits: allEquipment.reduce((sum, item) => sum + item.maintenanceCount, 0),
      retiredUnits: allEquipment.reduce((sum, item) => sum + item.retiredCount, 0),
      pausedCatalogs: allEquipment.filter((item) => item.isBorrowingPaused).length,
    };

    const matched = [];
    for (const item of allEquipment) {
      const units = unitsByEquipment.get(item.id) ?? [];

      if (category !== 'all' && item.category !== category) continue;

      if (availability === 'available' && (!item.canBorrow)) continue;
      if (availability === 'unavailable' && (item.available > 0 || item.isBorrowingPaused)) continue;
      if (availability === 'paused' && !item.isBorrowingPaused) continue;

      let statusMatchedUnits = units;
      if (unitStatus !== 'all') {
        statusMatchedUnits = units.filter((unit) => unit.status === unitStatus);
        if (!statusMatchedUnits.length) continue;
      }

      let matchedUnitCodes = [];
      if (rawQuery) {
        const typeText = normalizeSearchText(`${item.id} ${item.name} ${item.description} ${item.storageLocation}`);
        const typeHit = typeText.includes(rawQuery);
        const unitHits = statusMatchedUnits.filter((unit) =>
          normalizeSearchText(`${unit.code} ${unit.conditionNote}`).includes(rawQuery)
        );
        if (!typeHit && unitHits.length === 0) continue;
        matchedUnitCodes = unitHits.map((unit) => unit.code);
      } else if (unitStatus !== 'all') {
        matchedUnitCodes = statusMatchedUnits.map((unit) => unit.code);
      }

      matched.push({
        ...item,
        units,
        matchedUnitCodes,
      });
    }

    const pageSize = parsePositiveInt(params.pageSize, 4, { min: 1, max: 50 });
    const totalItems = matched.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const requestedPage = parsePositiveInt(params.page, 1, { min: 1, max: 10000 });
    const page = Math.min(requestedPage, totalPages);
    const startIndex = (page - 1) * pageSize;
    const pageItems = matched.slice(startIndex, startIndex + pageSize);

    return {
      items: pageItems,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasPrev: page > 1,
        hasNext: page < totalPages,
      },
      summary,
    };
  });

  queryBus.register(QUERIES.GET_EQUIPMENT_DETAIL, async (params = {}) => {
    const id = String(params.id ?? '').trim().toUpperCase();
    if (!id) throw new AppError(400, 'Thiếu mã loại thiết bị.');

    const equipment = await repository.findEquipment(id);
    if (!equipment) {
      throw new AppError(404, `Không tìm thấy loại thiết bị ${id}.`);
    }

    const unitsMap = await repository.listUnitsByEquipmentIds([equipment.id]);
    return {
      ...equipment,
      units: unitsMap.get(equipment.id) ?? [],
    };
  });
}
