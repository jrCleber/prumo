FROM golang:1.27.2-bookworm AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd/prumo-ai ./cmd/prumo-ai
COPY internal/assistant ./internal/assistant
RUN CGO_ENABLED=1 go build -trimpath -o /prumo-ai ./cmd/prumo-ai

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/* && mkdir /data && chown 65534:65534 /data
COPY --from=build /prumo-ai /usr/local/bin/prumo-ai
WORKDIR /data
USER 65534:65534
EXPOSE 8080
ENTRYPOINT ["prumo-ai"]
CMD ["serve","/run/secrets/prumo-ai.json"]
