FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
# no dependencies
COPY . .
ENV PORT=3000 DATA_DIR=/app/data
EXPOSE 3000
CMD ["node","server.js"]
