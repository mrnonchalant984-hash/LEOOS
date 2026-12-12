FROM maven:3.9-eclipse-temurin-21
RUN apt-get update && apt-get install -y --no-install-recommends bash ca-certificates unzip python3 && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace
