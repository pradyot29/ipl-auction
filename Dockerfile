FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY server/package.json server/
COPY shared/package.json shared/
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
COPY client/package.json client/
COPY server/package.json server/
COPY shared/package.json shared/
RUN npm ci --omit=dev --workspace=@ipl/server --no-audit --no-fund
COPY --from=build /app/client/dist client/dist
COPY --from=build /app/server/dist server/dist
USER node
EXPOSE 3000
CMD ["npm","start"]
