FROM node:20.9.0 as builder
WORKDIR /app
RUN curl -o- -L https://yarnpkg.com/install.sh | bash
COPY . .
RUN yarn install && yarn build

FROM nginx:latest
COPY --from=builder /app/docker-entrypoint.sh /docker-entrypoint2.sh
RUN sed -i 's/\r$//' /docker-entrypoint2.sh
COPY --from=builder /app/nginx.conf.template /
COPY --from=builder /app/apps/web/build /usr/share/nginx/html
COPY --from=builder /app/apps/web/public/api.html /usr/share/nginx/html/api.html
COPY --from=builder /app/apps/web/public/web /usr/share/nginx/html/web
COPY --from=builder /app/app /usr/share/nginx/html/app
ENTRYPOINT ["sh", "/docker-entrypoint2.sh"]
CMD ["nginx","-g","daemon off;"]
