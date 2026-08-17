"use client";
import React from "react";
import { HeroUIProvider } from "@heroui/system";
// NOTE: no next-themes provider here. Theming is owned by
// app/components/ThemeProvider.jsx, mounted in app/layout.js. A `next-themes`
// ThemeProvider used to be imported here but never rendered, leaving a third
// competing theme system in the tree.
import { Provider } from "react-redux";
import { PersistGate } from "redux-persist/integration/react";
import { persistor, store } from "../redux/store";
import { ToastProvider } from "@heroui/toast";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/app/lib/queryClientManager";
import { WebSocketProvider } from "@/app/WebSocketContext/WebSocketContext";

export function Providers({ children }) {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <QueryClientProvider client={queryClient}>
          <HeroUIProvider>
            <ToastProvider placement="top-right" />
            <WebSocketProvider>
              {children}
            </WebSocketProvider>
          </HeroUIProvider>
        </QueryClientProvider>
      </PersistGate>
    </Provider>
  );
}
