import axios from 'axios';
import { API_BASE_URL } from '@/config/serverApiConfig';

/**
 * Axios for pre-auth requests. Global axios.defaults may still hold Authorization from an old
 * session; this instance must not send Bearer on login/register/OTP.
 */
const authPublicAxios = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

authPublicAxios.interceptors.request.use((config) => {
  const headers = { ...(config.headers || {}) };
  delete headers.Authorization;
  delete headers.authorization;
  return { ...config, headers };
});

export default authPublicAxios;
