import { ValueTransformer } from 'typeorm';

/**
 * Postgres trả cột `decimal` về dạng string. Transformer này chuyển về number
 * khi đọc DB để tránh lỗi cộng chuỗi (vd: '100000.00' + '50000.00').
 */
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value === null || value === undefined ? value : parseFloat(value)),
};
