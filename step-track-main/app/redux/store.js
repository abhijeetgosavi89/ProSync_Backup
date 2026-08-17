import { configureStore, combineReducers } from "@reduxjs/toolkit";
import { persistStore, persistReducer } from "redux-persist";
import storage from "redux-persist/lib/storage";
import { userReducer } from "./userSlice";

const rootReducer = combineReducers({
  user: userReducer,
});

const persistConfig = {
  key: "root",
  storage,
  whitelist: ["user"], // Only persist the "user" slice
  // ✅ Add these for better control
  version: 1, // Version your persisted state
  migrate: (state) => {
    // Handle state migration if needed
    console.log("Migrating persisted state:", state);
    return Promise.resolve(state);
  },
  debug: process.env.NODE_ENV === 'development', // Enable debug in development
};

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [
          "persist/PERSIST",
          "persist/REHYDRATE",
          "persist/PAUSE",
          "persist/FLUSH",
          "persist/PURGE",
          "persist/REGISTER",
        ],
      },
    }),
  // ✅ Enable Redux DevTools only in development
  devTools: process.env.NODE_ENV !== 'production',
});

export const persistor = persistStore(store);

// // ✅ Add this for debugging in development
// if (process.env.NODE_ENV === 'development') {
//   console.log("Store initialized:", store.getState());
// }
