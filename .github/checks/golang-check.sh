#!/usr/bin/env bash

set -euo pipefail

echo "$(pwd)"

target="../../resources"


# TODO: Modify this script when go.mod is placed in resources folder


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


if ! command -v gofmt >/dev/null 2>&1 || ! command -v go >/dev/null 2>&1; then
    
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
   
    failed=0

    
    files_changed=""

    if ! files_changed="$(gofmt -l "${the_golang_files[@]}")"; then

        echo "Error: gofmt found syntax errors" >&2

        failed=1

    elif [[ -z "$files_changed" ]]; then

        echo "All ${#the_golang_files[@]} Go files are properly formatted already"
    
    else
        
        echo "Unformatted files found:" >&2
        
        echo "$files_changed" >&2
        
        gofmt -d "${the_golang_files[@]}" >&2
        
        failed=1

    fi

    
    if ! (cd "$target" && GO111MODULE=off go vet ./...); then

        echo "Error: go vet found code errors" >&2
    
        failed=1
    
    else
    
        echo "All Go files passed go vet"
    
    fi

    
    exit "$failed"

else

    echo "No files found in '$target'"

    exit 0

fi




