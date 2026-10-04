FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html styles.css admin.css i18n.js site.js home.js products.js admin.js robots.txt sitemap.xml favicon.ico /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
COPY locales/ /usr/share/nginx/html/locales/
COPY data/ /usr/share/nginx/html/data/
COPY products/ /usr/share/nginx/html/products/
COPY privacy/ /usr/share/nginx/html/privacy/
COPY terms/ /usr/share/nginx/html/terms/
COPY admin/ /usr/share/nginx/html/admin/

EXPOSE 80
