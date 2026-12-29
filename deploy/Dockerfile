FROM scratch
WORKDIR /app
COPY rodnik ./rodnik
COPY ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY frontend/dist-stage ./frontend/dist-stage
COPY backend/migrations ./backend/migrations
USER 65532:65532
ENTRYPOINT ["/app/rodnik"]
CMD ["-stage"]
