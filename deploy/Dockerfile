FROM scratch
WORKDIR /app
COPY rodnik ./rodnik
COPY frontend/dist-stage ./frontend/dist-stage
COPY backend/migrations ./backend/migrations
USER 65532:65532
ENTRYPOINT ["/app/rodnik"]
CMD ["-stage"]
