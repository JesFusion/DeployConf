module github.com/example/deployconf-backend

go 1.22

require (
	github.com/aws/aws-sdk-go-v2/config v1.27.27
	github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue v1.13.13
	github.com/aws/aws-sdk-go-v2/service/dynamodb v1.33.0
	github.com/prometheus/client_golang v1.19.1
)

// NOTE: no go.sum is checked in. This sandbox has no network access to the
// Go module proxy, so dependency versions above were pinned by hand from
// known-released tags instead of being resolved locally. The very first
// step of the CI pipeline (.github/workflows/deploy.yml) runs
// `go mod tidy && go mod download` with full network access, which
// generates/verifies go.sum before anything is built. Run the same two
// commands locally before your first `go build` if you want to work on
// this outside CI.
