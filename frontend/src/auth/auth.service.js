import { API_BASE_URL } from '@/config/serverApiConfig';

import axios from 'axios';
import authPublicAxios from '@/request/authPublicAxios';
import errorHandler from '@/request/errorHandler';
import successHandler from '@/request/successHandler';

export const login = async ({ loginData }) => {
  // Makes a POST request to the backend /login endpoint with the user's credentials
  try {
    const response = await authPublicAxios.post(
      `login?timestamp=${new Date().getTime()}`,
      loginData
    );

    const { status, data } = response;

    successHandler(
      { data, status },
      {
        notifyOnSuccess: false,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const lookupOtpPhone = async (phone) => {
  try {
    const response = await authPublicAxios.get(
      `auth/otp/lookup?phone=${encodeURIComponent(phone)}&t=${Date.now()}`
    );
    return response.data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const getOtpConfig = async () => {
  try {
    const response = await authPublicAxios.get(`auth/otp/config?t=${Date.now()}`);
    return response.data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const sendOtp = async ({ phone }) => {
  try {
    const response = await authPublicAxios.post(`auth/otp/send?t=${Date.now()}`, { phone });
    const { status, data } = response;
    successHandler(
      { data, status },
      {
        notifyOnSuccess: false,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const verifyOtp = async (payload) => {
  try {
    const response = await authPublicAxios.post(`auth/otp/verify?t=${Date.now()}`, payload);
    const { status, data } = response;
    successHandler(
      { data, status },
      {
        notifyOnSuccess: false,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const loginWithToken = async (token) => {
  try {
    const response = await axios.get(API_BASE_URL + `profile?t=${Date.now()}`, {
      headers: { Authorization: `Bearer ${token}` },
      withCredentials: true,
    });
    const { status, data } = response;
    successHandler(
      { data, status },
      {
        notifyOnSuccess: false,
        notifyOnFailed: true,
      }
    );
    return { success: true, result: { ...data.result, token } };
  } catch (error) {
    return errorHandler(error);
  }
};

export const register = async ({ registerData }) => {
  try {
    const response = await authPublicAxios.post(`register`, registerData);

    const { status, data } = response;

    successHandler(
      { data, status },
      {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const verify = async ({ userId, emailToken }) => {
  try {
    const response = await authPublicAxios.get(`verify/${userId}/${emailToken}`);

    const { status, data } = response;

    successHandler(
      { data, status },
      {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};

export const resetPassword = async ({ resetPasswordData }) => {
  try {
    const response = await authPublicAxios.post(`resetpassword`, resetPasswordData);

    const { status, data } = response;

    successHandler(
      { data, status },
      {
        notifyOnSuccess: true,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};
export const logout = async () => {
  axios.defaults.withCredentials = true;
  try {
    // window.localStorage.clear();
    const response = await axios.post(API_BASE_URL + `logout?timestamp=${new Date().getTime()}`);
    const { status, data } = response;

    successHandler(
      { data, status },
      {
        notifyOnSuccess: false,
        notifyOnFailed: true,
      }
    );
    return data;
  } catch (error) {
    return errorHandler(error);
  }
};

//  console.log(
//  '🚀 Welcome to Propiox ERP CRM! Did you know that we also offer commercial customization services? Contact us at hello@Propioxapp.com for more information.'
//  );
