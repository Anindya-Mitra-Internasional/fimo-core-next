FROM alpine:3.23
RUN --mount=type=secret,id=build_ca,target=/etc/ssl/certs/ca-certificates.crt apk upgrade --no-cache && apk add --no-cache minio && mkdir -p /data && chown minio:minio /data
USER minio
ENTRYPOINT ["/usr/bin/minio"]
CMD ["server","/data"]
