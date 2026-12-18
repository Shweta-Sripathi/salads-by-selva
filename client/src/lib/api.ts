import axios from 'axios';
import { supabase } from './supabase';
import { useAuthStore } from '../store';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach fresh Supabase access token automatically on every request
api.interceptors.request.use(async (config) => {
  let token = useAuthStore.getState().token;
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      token = data.session.access_token;
    }
  }
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Cleanly reset Zustand auth store on 401 without causing redirect loops
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const store = useAuthStore.getState();
      if (store.isAuthenticated) {
        store.logout();
        if (supabase) await supabase.auth.signOut().catch(() => {});
      }
    }
    return Promise.reject(error);
  }
);

export default api;
