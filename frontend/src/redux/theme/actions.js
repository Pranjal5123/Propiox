import * as actionTypes from './types';
import storePersist from '@/redux/storePersist';

export const setTheme = (theme) => {
  storePersist.set('theme', theme);
  return {
    type: actionTypes.SET_THEME,
    payload: theme,
  };
};
