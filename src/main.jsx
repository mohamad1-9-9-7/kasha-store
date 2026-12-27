import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";
import ErrorBoundary from "./components/ErrorBoundary.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { CartProvider } from "./context/CartContext.jsx";
import { LanguageProvider } from "./context/LanguageContext.jsx";
import { WishlistProvider } from "./context/WishlistContext.jsx";
import { LikesProvider } from "./context/LikesContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import { installGlobalErrorHandlers } from "./utils/errorReporter.js";

installGlobalErrorHandlers();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <CartProvider>
              <WishlistProvider>
                <LikesProvider><App /></LikesProvider>
              </WishlistProvider>
            </CartProvider>
          </ToastProvider>
        </LanguageProvider>
        </ThemeProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
