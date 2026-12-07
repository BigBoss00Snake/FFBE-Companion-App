# A self-contained image of the companion: nginx serving site/ (no bind mount needed).
#   docker build -t ffbe-companion .
#   docker run -d --name ffbe-companion -p 8820:80 ffbe-companion     then open http://localhost:8820
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY site /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=60s --timeout=5s CMD wget -q -O /dev/null http://127.0.0.1/games/index.json || exit 1
