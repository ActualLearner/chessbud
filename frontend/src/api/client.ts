import { createTypedClient, type Middleware } from "./httpClient";
import type { paths } from "./schema";
import { useAuthStore } from "../stores/auth";

export const apiBaseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
export const api = createTypedClient<paths>({ baseUrl: apiBaseUrl });

const authMiddleware: Middleware = {
  onRequest({ request }) {
    const token = useAuthStore.getState().token;
    if (token) {
      request.headers.set("Authorization", `Bearer ${token}`);
    }
    return request;
  },
  onResponse({ response }) {
    if (response.status === 401) {
      useAuthStore.getState().clearAuth();
    }
    return response;
  },
};

api.use(authMiddleware);
