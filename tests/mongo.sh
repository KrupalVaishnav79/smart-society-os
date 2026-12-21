#!/bin/sh
set -eu
container=$(docker run --rm -d -p 127.0.0.1::27017 mongo:8.0)
trap 'docker stop "$container" >/dev/null' EXIT
port=$(docker port "$container" 27017/tcp | cut -d: -f2)
export MONGODB_URI="mongodb://127.0.0.1:$port"
npm run db:init
npm run db:init
TEST_MONGO_PORT="$port" npm test
