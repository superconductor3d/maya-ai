FROM nginx:alpine
RUN apk add --no-cache tor
COPY . /usr/share/nginx/html/
COPY server/multi/nginx.conf /etc/nginx/conf.d/default.conf
COPY server/multi/torrc /etc/tor/torrc
COPY server/multi/start.sh /start.sh
RUN chmod +x /start.sh && mkdir -p /var/lib/tor/onion && chown -R tor /var/lib/tor && chmod 700 /var/lib/tor/onion
EXPOSE 8080
CMD ["/start.sh"]
