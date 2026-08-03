import * as actionTypes from './types';
import storePersist from '@/redux/storePersist';

const INITIAL_STATE = {
  theme: storePersist.get('theme') || 'light',
};

const themeReducer = (state = INITIAL_STATE, action) => {
  switch (action.type) {
    case actionTypes.SET_THEME:
      return {
        ...state,
        theme: action.payload,
      };
    default:
      return state;
  }
};

export default themeReducer;
