import { createSelector } from 'reselect';

const selectThemeState = (state) => state.theme;

export const selectTheme = createSelector([selectThemeState], (theme) => theme.theme);
