FROM golang:1.24-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends bash ca-certificates unzip python3 && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace
