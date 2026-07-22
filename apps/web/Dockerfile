# Prefer Hub-free builds when possible; node/nginx still come from docker.io.
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Vite/tsc live in devDependencies; deps stage already installed them via npm ci.
RUN npm run build

FROM node:22-alpine AS development
WORKDIR /app
ENV NODE_ENV=development
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

# Final stage = production so a bare `docker build` (no --target) never ships Vite.
FROM nginx:1.27-alpine AS production
ENV NODE_ENV=production
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/health || exit 1
# Fail loud if someone accidentally overwrote the image with a Node/Vite stage.
LABEL logbook.web.mode="production" \
      logbook.web.server="nginx"
CMD ["nginx", "-g", "daemon off;"]
