# ---- build
FROM golang:1.27-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /epilog .

# ---- run
FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 1000 epilog \
 && mkdir -p /app/pb_data && chown epilog:epilog /app/pb_data
COPY --from=build /epilog /usr/local/bin/epilog
USER epilog
WORKDIR /app
VOLUME /app/pb_data
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8090/api/health || exit 1
ENTRYPOINT ["epilog", "serve", "--http=0.0.0.0:8090", "--dir=/app/pb_data"]
