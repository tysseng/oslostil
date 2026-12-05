FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
RUN npm install -g pnpm@12.21.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY src ./src
USER node
EXPOSE 8080
CMD ["node", "src/index.ts"]
