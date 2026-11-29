/**
 * `/admin/**` GET 查询参数 Spring MVC 序列化与批量删除路径编码工具。
 *
 * @author Ateng
 * @since 2026-11-29
 */

function isPlainQueryRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function stringifyQueryScalar(value: unknown): string | undefined {
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return String(value);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return undefined;
}

function appendPlainRecordEntries(
  searchParams: URLSearchParams,
  prefix: string,
  record: Record<string, unknown>,
): void {
  for (const [nestedKey, nestedValue] of Object.entries(record)) {
    const scalar = stringifyQueryScalar(nestedValue);
    if (scalar !== undefined) {
      searchParams.append(`${prefix}.${nestedKey}`, scalar);
    }
  }
}

/**
 * 将管理端 GET 查询对象序列化为兼容 Spring MVC `@Valid` 绑定规范的查询字符串：
 * - 自动剔除 `undefined` 与 `null`；
 * - 对象数组（如 `sorts`）展开为 `sorts[0].property=...&sorts[0].direction=...`；
 * - 标量数组展开为同名重复键（`names=a&names=b`）。
 *
 * @param params 原始查询参数对象
 * @returns URL 编码后的查询字符串（不含前导 `?`）
 */
export function serializeAdminQueryParams(
  params: Record<string, unknown>,
): string {
  const searchParams = new URLSearchParams();
  for (const [key, rawValue] of Object.entries(params)) {
    if (rawValue === undefined || rawValue === null) {
      continue;
    }
    if (Array.isArray(rawValue)) {
      rawValue.forEach((item, index) => {
        if (item === undefined || item === null) {
          return;
        }
        if (isPlainQueryRecord(item)) {
          appendPlainRecordEntries(searchParams, `${key}[${index}]`, item);
          return;
        }
        const scalar = stringifyQueryScalar(item);
        if (scalar !== undefined) {
          searchParams.append(key, scalar);
        }
      });
      continue;
    }
    if (isPlainQueryRecord(rawValue)) {
      appendPlainRecordEntries(searchParams, key, rawValue);
      continue;
    }
    const scalar = stringifyQueryScalar(rawValue);
    if (scalar !== undefined) {
      searchParams.append(key, scalar);
    }
  }
  return searchParams.toString();
}

/**
 * 归一化批量路径参数（如批量删除主键值）为去重且 URL 编码的逗号分隔字符串。
 *
 * @param ids 单个、逗号分隔字符串或字符串数组形式的主键集合
 * @returns 去重并 URL 编码后的逗号分隔字符串；无有效主键时返回空串
 */
export function formatBatchPathIds(ids: readonly string[] | string): string {
  const items = Array.isArray(ids) ? ids : String(ids).split(',');
  const normalized = [
    ...new Set(items.map((item) => item.trim()).filter(Boolean)),
  ];
  return normalized.map((item) => encodeURIComponent(item)).join(',');
}
