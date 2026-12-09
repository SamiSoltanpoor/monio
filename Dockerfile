# مونیو — سرور و دیتابیس، اجرای خودکار با Docker
FROM node:22-alpine

WORKDIR /app
COPY . .

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080

EXPOSE 8080

# دیتابیس در /app/server/data ساخته می‌شود؛ این مسیر را به volume وصل کنید
CMD ["node", "server/src/server.js"]
