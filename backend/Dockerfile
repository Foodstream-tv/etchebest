# Alpine is pinned (3.25): FFmpeg comes from its packages, and a new FFmpeg once stalled the recording command
# and every replay was lost. A stable Alpine branch only gets fixes, so the FFmpeg major stays the one tested.
# To move to a newer Alpine, change both ALPINE lines below together and let the CI record a live with it.
ARG ALPINE=3.25

# The build stage keeps Go and the sources: the CI runs the recording tests in it (target "build").
FROM golang:1.26-alpine${ALPINE} AS build

WORKDIR /foodstream

# System packages rarely change: keep them *before* the sources so that editing Go code does not reinstall
# ffmpeg on every rebuild.
RUN apk add --no-cache ffmpeg mailcap

COPY go.mod go.sum ./

# BuildKit cache mounts keep the module download and the compiler cache between builds: only the
# packages that changed are recompiled.
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY . .

RUN --mount=type=cache,target=/go/pkg/mod \
    --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o etchebest ./cmd/server/main.go

# The image that runs: the binary, FFmpeg and the MIME types, without the Go toolchain (about 500 MB less).
FROM alpine:${ALPINE}

RUN apk add --no-cache ffmpeg mailcap tzdata ca-certificates

WORKDIR /foodstream

# Live HLS, replays and uploads all live under one volume (/foodstream/data) so they survive container
# recreation, and so that moving a finished live from ./hls to ./storage/replays is an instant rename
# on the same filesystem instead of a multi-GB copy. The app keeps using ./hls and ./storage.
RUN mkdir -p /foodstream/data/hls /foodstream/data/storage/uploads /foodstream/data/storage/replays \
    && ln -s /foodstream/data/hls /foodstream/hls \
    && ln -s /foodstream/data/storage /foodstream/storage

COPY --from=build /foodstream/etchebest ./etchebest

EXPOSE 8081
EXPOSE 50000-50100/udp

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${BACKEND_PORT:-8081}/" || exit 1

CMD ["./etchebest"]
