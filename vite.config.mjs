import tailwindcss from "@tailwindcss/vite";
export default {
  envDir: false,
  publicDir: false,
  build: { sourcemap: false },
  plugins: [tailwindcss()],
  server: {
    host: "127.0.0.1",
    cors: false,
    proxy: { "/api": "http://127.0.0.1:8000" },
    fs: {
      deny: [
        "**/.env*",
        "**/*.{crt,pem,key,p12,pfx,db,sql,bak}",
        "**/.git/**",
        "**/*.sqlite*",
        "**/.npmrc",
        "**/secrets/**",
        "**/certs/**",
      ],
    },
  },
};
