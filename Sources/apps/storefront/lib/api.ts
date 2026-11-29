/**
 * Unified API Client for Storefront & Backoffice.
 * Communicates with Backend REST endpoints at /api/v1.
 */

export interface ApiResponse<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: {
    code: string;
    message: string;
    requiredPermission?: string;
  };
}

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'id_' + Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
    body?: any;
    headers?: Record<string, string>;
    csrfToken?: string;
    idempotencyKey?: boolean | string;
    timeoutMs?: number;
    silent?: boolean;
  } = {}
): Promise<ApiResponse<T>> {
  const method = options.method || 'GET';
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    ...options.headers,
  };

  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('verite_staff_token');
    if (token && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const storedCsrf = localStorage.getItem('verite_csrf_token');
    if (storedCsrf && !headers['X-CSRF-Token'] && !options.csrfToken) {
      headers['X-CSRF-Token'] = storedCsrf;
    }
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.csrfToken) {
    headers['X-CSRF-Token'] = options.csrfToken;
  }

  if (options.idempotencyKey) {
    headers['Idempotency-Key'] =
      typeof options.idempotencyKey === 'string'
        ? options.idempotencyKey
        : generateUUID();
  }

  const url = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 8000);

    const res = await fetch(url, {
      method,
      headers,
      body: options.body instanceof FormData ? options.body : (options.body ? JSON.stringify(options.body) : undefined),
      credentials: 'include',
      signal: controller.signal,
    });

    clearTimeout(timer);

    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }

    if (!res.ok) {
      const errorObj = json?.error || {
        code: `HTTP_${res.status}`,
        message: json?.message || (res.status === 403
          ? 'Bạn không có quyền thực hiện thao tác này.'
          : res.status >= 500
          ? 'Máy chủ gặp lỗi xử lý. Vui lòng thử lại sau.'
          : 'Yêu cầu không thành công.'),
      };
      if (typeof window !== 'undefined') {
        if (res.status === 401) {
          window.dispatchEvent(new CustomEvent('verite:unauthorized'));
        } else if (res.status === 403) {
          window.dispatchEvent(new CustomEvent('verite:forbidden', {
            detail: { status: res.status, code: errorObj.code, message: errorObj.message, endpoint: url, method }
          }));
        }
        if (!options.silent && res.status !== 401 && (method !== 'GET' || res.status === 403 || res.status >= 500)) {
          window.dispatchEvent(new CustomEvent('verite:api-error', {
            detail: { status: res.status, code: errorObj.code, message: errorObj.message, endpoint: url, method }
          }));
        }
      }
      return {
        ok: false,
        status: res.status,
        error: errorObj,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: json?.data ?? json,
    };
  } catch (err: any) {
    console.warn(`[API] Request to ${url} failed or timed out:`, err?.message || err);
    const message = err?.name === 'AbortError'
      ? 'Yêu cầu quá thời gian chờ phản hồi từ máy chủ. Vui lòng thử lại.'
      : 'Không thể kết nối đến máy chủ API hoặc đường truyền bị gián đoạn.';
    if (typeof window !== 'undefined' && !options.silent && method !== 'GET') {
      window.dispatchEvent(new CustomEvent('verite:api-error', {
        detail: { status: 0, code: 'NETWORK_ERROR', message, endpoint: url, method }
      }));
    }
    return {
      ok: false,
      status: 0,
      error: {
        code: 'NETWORK_ERROR',
        message,
      },
    };
  }
}
