import { AppError } from '../../domain/errors.js';

export const VALID_CATEGORIES = new Set(['imaging', 'audio', 'accessories', 'storage']);
export const PRESET_PHOTOS = new Set(['camera', 'gimbal', 'recorder', 'ssd']);

const EQUIPMENT_ID_PATTERN = /^[A-Z0-9][A-Z0-9-]{1,23}$/;
const SAFE_ASSET_PATH = /^\/assets\/[a-z0-9._/-]+$/i;
const SAFE_HTTP_URL = /^https?:\/\/[^\s"'<>]+$/i;
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i;

export function normalizeSearchText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .trim();
}

export function validateEquipmentId(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new AppError(400, 'Mã loại thiết bị không được để trống.');
  }
  const normalized = raw.trim().toUpperCase();
  if (!EQUIPMENT_ID_PATTERN.test(normalized)) {
    throw new AppError(400, 'Mã loại thiết bị gồm 2–24 ký tự chữ hoa, số hoặc dấu gạch ngang (ví dụ: TB-007).');
  }
  return normalized;
}

export function validatePhoto(raw) {
  const value = typeof raw === 'string' && raw.trim() ? raw.trim() : 'camera';
  if (PRESET_PHOTOS.has(value)) return value;
  if (SAFE_ASSET_PATH.test(value) || SAFE_HTTP_URL.test(value)) {
    if (value.length > 500) throw new AppError(400, 'Đường dẫn ảnh tối đa 500 ký tự.');
    return value;
  }
  if (SAFE_DATA_IMAGE.test(value)) {
    if (value.length > 24000) throw new AppError(400, 'Ảnh dữ liệu trực tiếp vượt quá dung lượng cho phép.');
    return value;
  }
  throw new AppError(400, 'Ảnh thiết bị phải là mẫu có sẵn (camera, gimbal, recorder, ssd) hoặc đường dẫn ảnh hợp lệ.');
}

function validateCommonCatalogFields(input) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    throw new AppError(400, 'Tên loại thiết bị phải từ 2 đến 120 ký tự.');
  }

  const category = typeof input.category === 'string' ? input.category.trim() : '';
  if (!VALID_CATEGORIES.has(category)) {
    throw new AppError(400, 'Nhóm thiết bị phải thuộc một trong các nhóm: imaging, audio, accessories, storage.');
  }

  const description = typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length < 1 || description.length > 400) {
    throw new AppError(400, 'Mô tả thiết bị phải từ 1 đến 400 ký tự.');
  }

  const storageLocation = typeof input.storageLocation === 'string' ? input.storageLocation.trim() : '';
  if (storageLocation.length < 1 || storageLocation.length > 120) {
    throw new AppError(400, 'Vị trí lưu kho phải từ 1 đến 120 ký tự.');
  }

  const photo = validatePhoto(input.photo);

  return { name, category, description, photo, storageLocation };
}

export function validateCreateEquipmentInput(input) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu tạo loại thiết bị không hợp lệ.');
  }

  const id = input.id !== undefined && String(input.id).trim() !== ''
    ? validateEquipmentId(input.id)
    : null;

  const fields = validateCommonCatalogFields(input);

  const initialUnits = input.initialUnits === undefined || input.initialUnits === ''
    ? 0
    : Number(input.initialUnits);
  if (!Number.isSafeInteger(initialUnits) || initialUnits < 0 || initialUnits > 50) {
    throw new AppError(400, 'Số lượng thiết bị vật lý khởi tạo phải là số nguyên từ 0 đến 50.');
  }

  return {
    id,
    ...fields,
    initialUnits,
    isBorrowingPaused: Boolean(input.isBorrowingPaused),
  };
}

export function validateUpdateEquipmentInput(input, current) {
  if (!input || typeof input !== 'object') {
    throw new AppError(400, 'Dữ liệu cập nhật loại thiết bị không hợp lệ.');
  }

  const merged = {
    name: input.name !== undefined ? input.name : current.name,
    category: input.category !== undefined ? input.category : current.category,
    description: input.description !== undefined ? input.description : current.description,
    photo: input.photo !== undefined ? input.photo : current.photo,
    storageLocation: input.storageLocation !== undefined ? input.storageLocation : current.storageLocation,
  };

  return validateCommonCatalogFields(merged);
}

export function validateBorrowingStatusInput(input) {
  if (!input || typeof input !== 'object' || typeof input.paused !== 'boolean') {
    throw new AppError(400, 'Trạng thái tạm ngừng cho mượn phải là giá trị đúng hoặc sai (boolean).');
  }
  return { paused: input.paused };
}

export function generateNextEquipmentId(existingIds) {
  const existingSet = new Set(existingIds.map((id) => String(id).toUpperCase()));
  let seq = 1;
  while (existingSet.has(`TB-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `TB-${String(seq).padStart(3, '0')}`;
}
