import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

class ApiClient {
  private readonly client: AxiosInstance;
  private isRefreshing = false;
  private refreshQueue: Array<{
    resolve: (token: string) => void;
    reject: (err: unknown) => void;
  }> = [];

  constructor() {
    this.client = axios.create({
      baseURL: `${API_BASE_URL}/api/v1`,
      withCredentials: true,
      timeout: 30000,
      headers: { 'Content-Type': 'application/json' },
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // Request: attach access token
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        if (typeof window !== 'undefined') {
          const token = localStorage.getItem('accessToken');
          if (token) {
            config.headers.Authorization = `Bearer ${token}`;
          }
        }
        return config;
      },
    );

    // Response: handle 401 with token refresh
    this.client.interceptors.response.use(
      (res) => res,
      async (error: AxiosError) => {
        const originalRequest = error.config as InternalAxiosRequestConfig & {
          _retry?: boolean;
        };

        if (error.response?.status !== 401 || originalRequest._retry) {
          return Promise.reject(error);
        }

        if (this.isRefreshing) {
          return new Promise((resolve, reject) => {
            this.refreshQueue.push({ resolve, reject });
          }).then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return this.client(originalRequest);
          });
        }

        originalRequest._retry = true;
        this.isRefreshing = true;

        try {
          const { data } = await this.client.post('/auth/refresh');
          const newToken = data.data.accessToken as string;
          localStorage.setItem('accessToken', newToken);

          this.refreshQueue.forEach((p) => p.resolve(newToken));
          this.refreshQueue = [];

          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return this.client(originalRequest);
        } catch (refreshError) {
          this.refreshQueue.forEach((p) => p.reject(refreshError));
          this.refreshQueue = [];
          localStorage.removeItem('accessToken');
          window.location.href = '/auth/login';
          return Promise.reject(refreshError);
        } finally {
          this.isRefreshing = false;
        }
      },
    );
  }

  get instance(): AxiosInstance {
    return this.client;
  }
}

export const apiClient = new ApiClient().instance;

// ─── Typed API helpers ────────────────────────────────────────────────────────

export const authApi = {
  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => apiClient.post('/auth/register', data),

  login: (data: { email: string; password: string }) =>
    apiClient.post('/auth/login', data),

  logout: () => apiClient.post('/auth/logout'),

  getMe: () => apiClient.get('/auth/me'),

  refresh: () => apiClient.post('/auth/refresh'),
};

export const productsApi = {
  getAll: (params?: Record<string, unknown>) =>
    apiClient.get('/products', { params }),

  getOne: (idOrSlug: string) => apiClient.get(`/products/${idOrSlug}`),

  create: (data: unknown) => apiClient.post('/products', data),

  update: (id: string, data: unknown) => apiClient.patch(`/products/${id}`, data),

  delete: (id: string) => apiClient.delete(`/products/${id}`),
};

export const ordersApi = {
  create: (data: unknown) => apiClient.post('/orders', data),

  getMyOrders: (params?: { page?: number; limit?: number }) =>
    apiClient.get('/orders', { params }),

  getOne: (id: string) => apiClient.get(`/orders/${id}`),

  cancel: (id: string) => apiClient.delete(`/orders/${id}/cancel`),
};

export const paymentsApi = {
  createIntent: (data: { orderId: string; amount: number; currency?: string }) =>
    apiClient.post('/payments/intent', data),

  getByOrder: (orderId: string) => apiClient.get(`/payments/order/${orderId}`),
};

export const adminApi = {
  confirmOrder: (orderId: string) =>
    apiClient.post(`/admin/orders/${orderId}/confirm`),

  cancelOrder: (orderId: string, reason: string) =>
    apiClient.post(`/admin/orders/${orderId}/cancel`, { reason }),

  getDashboard: () => apiClient.get('/admin/dashboard'),

  getLogs: (params?: { page?: number; limit?: number }) =>
    apiClient.get('/admin/logs', { params }),
};
