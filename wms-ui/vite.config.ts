import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const runtimeApiBaseUrl =
  process.env.VITE_API_BASE_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  process.env.API_BASE_URL ||
  "";

export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_", "REACT_APP_", "API_"],
  define: {
    __RUNTIME_API_BASE_URL__: JSON.stringify(runtimeApiBaseUrl),
  },
  server: {
    host: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT || 5173),
  },
});
