#!/usr/bin/env bash

set -euo pipefail

target="$1"

if [[ ! -d "$target" ]]; then

  echo "Folder '$target' does not exist" >&2

  exit 1

fi



root_run() {

    if [[ "$EUID" -eq 0 ]]; then

        "$@"

    elif command -v sudo >/dev/null 2>&1; then

        sudo -n "$@"

    else

        echo "root priveledges not enabled. sudo is needed!"

        exit 1

    fi
}



if ! command -v gofmt >/dev/null 2>&1; then

    echo "gofmt isn't available on this system. Installing golang-go..."

    root_run apt-get update -qq

    root_run env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq golang-go

else

    echo "gofmt has already been installed ($(command -v gofmt))"

fi



mapfile -d '' the_golang_files < <(
    find "$target" -type f -name "*.go" -print0
)



if [[ ! "${#the_golang_files[@]}" -eq 0 ]]; then

    files_changed="$(gofmt -l "${the_golang_files[@]}")"
    
    if [[ -z "$files_changed" ]]; then

        echo "All ${#the_golang_files[@]} Go files are properly formatted already"

    else

        echo "Formatted the following files:"

        echo "$files_changed"

    fi

else

    echo "No files found in '$target'"

    exit 0

fi




