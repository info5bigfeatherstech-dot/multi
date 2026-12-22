import { configureStore } from '@reduxjs/toolkit';
import reviewsReducer from './reviewsSlice';

export const storefrontStore = configureStore({
  reducer: {
    reviews: reviewsReducer,
  },
  devTools: process.env.NODE_ENV !== 'production',
});
