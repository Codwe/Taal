FROM node:24-bookworm-slim
WORKDIR /srv/taal
RUN mkdir -p /srv/taal/data && chown node:node /srv/taal/data
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node server.mjs storage.mjs ./
COPY --chown=node:node app/api/ ./app/api/
COPY --chown=node:node dist/ ./dist/
ENV HOST=0.0.0.0 PORT=3000 DATA_DIR=/srv/taal/data
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
