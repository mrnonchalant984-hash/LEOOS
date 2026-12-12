FROM php:8.3-cli
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
RUN apt-get update && apt-get install -y --no-install-recommends bash ca-certificates unzip git python3 libonig-dev libxml2-dev libzip-dev python3 libonig-dev libxml2-dev libzip-dev && docker-php-ext-install mbstring pdo_mysql zip && rm -rf /var/lib/apt/lists/*
WORKDIR /workspace
