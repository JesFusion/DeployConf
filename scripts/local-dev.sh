#!/bin/sh
# POSIX sh. Runs the whole stack locally with Docker, no AWS required:
# a local DynamoDB (via dynamodb-local's Docker image) stands in for AWS
# DynamoDB, so you can develop/test the full register -> store -> list ->
# delete flow before ever touching the cloud.
set -eu

cd "$(dirname "$0")/.."

echo "==> Starting local DynamoDB + backend + frontend..."
docker compose -f docker-compose.local.yml up --build "$@"
