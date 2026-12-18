import type { LotDetail, LotState } from './lot-ui';

export type Step = LotDetail['steps'][number];
export type Action =
  { kind: 'create' } | { kind: 'edit' | 'delete'; step: Step } | { kind: 'correction' };
export type Photo = { preview: string; id: string } | { preview: string; file: File };
export type Fields = Pick<Step, 'stepDate' | 'title' | 'body'>;
export type Payload = Partial<Fields> & { imageIds?: string[] };
export const messages = {
  invalid: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường báo lỗi.',
  missing: 'Mỗi mốc cần ít nhất một ảnh minh chứng.',
  image: 'Ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP, tối đa 10 MB, tối đa 10 ảnh.',
  failed: 'Chưa lưu thành công. Hệ thống vẫn giữ dữ liệu bạn nhập, vui lòng thử lại.',
};

export function lockMessage(state: LotState, action: Action['kind']) {
  if (action === 'correction') {
    return state === 'SHIPPED'
      ? ''
      : 'Ghi chú đính chính chỉ dành cho lô đã xuất xưởng. Với lô này, hãy sửa trực tiếp mốc sai và mở lại lô trước nếu lô đang Hoàn thành.';
  }
  if (state === 'COMPLETED')
    return 'Lô đang ở trạng thái Hoàn thành, không thêm, sửa hoặc xóa mốc. Hãy mở lại lô để chỉnh sửa.';
  if (state === 'SHIPPED')
    return 'Lô đã xuất xưởng, không thêm, sửa hoặc xóa mốc. Hãy thêm ghi chú đính chính nếu cần đính chính.';
  return '';
}

export function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
}

export function validateField(field: keyof Fields, value: string, startDate: string) {
  if (field === 'stepDate') {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value < startDate ||
      value > today() ||
      Number.isNaN(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      return 'Chọn ngày từ ngày bắt đầu lô đến hôm nay.';
    return '';
  }
  const text = value.trim();
  if (!text || text.includes('\0') || Array.from(text).length > (field === 'title' ? 100 : 1000))
    return field === 'title'
      ? 'Nhập tên công đoạn từ 1 đến 100 ký tự.'
      : 'Nhập nội dung từ 1 đến 1.000 ký tự.';
  return '';
}

export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

export function validSelection(count: number, files: File[]) {
  return (
    count + files.length <= 10 &&
    files.every(
      (file) => imageTypes.includes(file.type) && file.size > 0 && file.size <= 10 * 1024 * 1024,
    )
  );
}

export async function resolveImages(
  photos: Photo[],
  uploaded: WeakMap<File, string>,
  upload: (file: File) => Promise<string>,
) {
  const ids: string[] = [];
  for (const photo of photos) {
    if ('id' in photo) {
      ids.push(photo.id);
    } else {
      const id = uploaded.get(photo.file) ?? (await upload(photo.file));
      uploaded.set(photo.file, id);
      ids.push(id);
    }
  }
  return ids;
}

// If the network failed after sending, check the server snapshot before retrying.
export function alreadyApplied(
  before: LotDetail,
  after: LotDetail,
  action: Action,
  payload: Payload = {},
) {
  if (action.kind === 'delete') return !after.steps.some((step) => step.id === action.step.id);
  if (action.kind === 'correction') {
    return after.corrections.some(
      (note) =>
        !note.stepId &&
        note.body === payload.body &&
        !before.corrections.some((old) => old.id === note.id),
    );
  }
  return after.steps.some((step) => {
    if (action.kind === 'edit' && step.id !== action.step.id) return false;
    if (action.kind === 'create' && before.steps.some((old) => old.id === step.id)) return false;
    const { title, body, stepDate, imageIds } = payload;
    return (
      (title === undefined || step.title === title) &&
      (body === undefined || step.body === body) &&
      (stepDate === undefined || step.stepDate === stepDate) &&
      (!imageIds ||
        (step.images.length === imageIds.length &&
          imageIds.every((id, i) => step.images[i].id === id)))
    );
  });
}
