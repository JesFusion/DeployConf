# Two tables, see backend/internal/store/dynamo.go for why: a single-table
# Scan+conditional-Put would race under concurrent signups for the same
# email, so uniqueness gets its own keyed table written via a transaction.

resource "aws_dynamodb_table" "users" {
  name         = "${local.name}-users"
  billing_mode = "PAY_PER_REQUEST" # no capacity planning needed for a landing page's traffic
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  tags = local.tags
}

resource "aws_dynamodb_table" "email_locks" {
  name         = "${local.name}-user-emails"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "email_lower"

  attribute {
    name = "email_lower"
    type = "S"
  }

  point_in_time_recovery {
    enabled = true
  }

  tags = local.tags
}
