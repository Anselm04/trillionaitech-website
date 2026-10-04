FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html styles.css app.js boot.js 404.html privacy.html terms.html refunds.html affiliate-disclosure.html robots.txt sitemap.xml /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/
COPY free/ /usr/share/nginx/html/free/
COPY downloads/ /usr/share/nginx/html/downloads/

EXPOSE 80
