package store

import (
	"context"
	"errors"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"

	"github.com/example/deployconf-backend/internal/models"
)

// Dynamo implements Store on top of two DynamoDB tables (both provisioned
// by Terraform, see infra/terraform/dynamodb.tf):
//
//   - usersTable  (PK: id)          the user records themselves.
//   - emailsTable (PK: email_lower) one item per registered email, used
//     purely to enforce the case-insensitive uniqueness constraint from
//     ARCHITECTURE.md. DynamoDB only guarantees uniqueness on an item's
//     own primary key, so email uniqueness needs its own keyed item; a
//     Scan-then-Put would race under concurrent signups.
//
// Create and Delete touch both tables inside a single TransactWriteItems
// call so the two tables never drift out of sync with each other.
type Dynamo struct {
	client      *dynamodb.Client
	usersTable  string
	emailsTable string
}

func NewDynamo(client *dynamodb.Client, usersTable, emailsTable string) *Dynamo {
	return &Dynamo{client: client, usersTable: usersTable, emailsTable: emailsTable}
}

type emailLock struct {
	EmailLower string `dynamodbav:"email_lower"`
	UserID     string `dynamodbav:"user_id"`
}

func (d *Dynamo) Ping(ctx context.Context) error {
	_, err := d.client.DescribeTable(ctx, &dynamodb.DescribeTableInput{
		TableName: aws.String(d.usersTable),
	})
	return err
}

func (d *Dynamo) CreateUser(ctx context.Context, user models.User) (models.User, error) {
	userItem, err := attributevalue.MarshalMap(user)
	if err != nil {
		return models.User{}, err
	}
	lockItem, err := attributevalue.MarshalMap(emailLock{
		EmailLower: strings.ToLower(user.Email),
		UserID:     user.ID,
	})
	if err != nil {
		return models.User{}, err
	}

	_, err = d.client.TransactWriteItems(ctx, &dynamodb.TransactWriteItemsInput{
		TransactItems: []types.TransactWriteItem{
			{
				Put: &types.Put{
					TableName:           aws.String(d.emailsTable),
					Item:                lockItem,
					ConditionExpression: aws.String("attribute_not_exists(email_lower)"),
				},
			},
			{
				Put: &types.Put{
					TableName:           aws.String(d.usersTable),
					Item:                userItem,
					ConditionExpression: aws.String("attribute_not_exists(id)"),
				},
			},
		},
	})
	if err != nil {
		var cancelled *types.TransactionCanceledException
		if errors.As(err, &cancelled) {
			// The email-lock Put is TransactItems[0]; if its condition
			// failed, that email is already taken.
			if len(cancelled.CancellationReasons) > 0 &&
				cancelled.CancellationReasons[0].Code != nil &&
				*cancelled.CancellationReasons[0].Code == "ConditionalCheckFailed" {
				return models.User{}, ErrDuplicateEmail
			}
		}
		return models.User{}, err
	}
	return user, nil
}

func (d *Dynamo) ListUsers(ctx context.Context) ([]models.User, error) {
	var users []models.User
	paginator := dynamodb.NewScanPaginator(d.client, &dynamodb.ScanInput{
		TableName: aws.String(d.usersTable),
	})
	for paginator.HasMorePages() {
		page, err := paginator.NextPage(ctx)
		if err != nil {
			return nil, err
		}
		var batch []models.User
		if err := attributevalue.UnmarshalListOfMaps(page.Items, &batch); err != nil {
			return nil, err
		}
		users = append(users, batch...)
	}

	// Most-recently-created first, per ARCHITECTURE.md. ISO-8601 UTC
	// timestamps sort correctly as plain strings.
	for i := 1; i < len(users); i++ {
		for j := i; j > 0 && users[j].CreatedAt > users[j-1].CreatedAt; j-- {
			users[j], users[j-1] = users[j-1], users[j]
		}
	}
	if users == nil {
		users = []models.User{}
	}
	return users, nil
}

func (d *Dynamo) GetUser(ctx context.Context, id string) (models.User, error) {
	out, err := d.client.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(d.usersTable),
		Key:       map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: id}},
	})
	if err != nil {
		return models.User{}, err
	}
	if out.Item == nil {
		return models.User{}, ErrNotFound
	}
	var user models.User
	if err := attributevalue.UnmarshalMap(out.Item, &user); err != nil {
		return models.User{}, err
	}
	return user, nil
}

func (d *Dynamo) DeleteUser(ctx context.Context, id string) error {
	user, err := d.GetUser(ctx, id)
	if err != nil {
		return err // includes ErrNotFound
	}

	_, err = d.client.TransactWriteItems(ctx, &dynamodb.TransactWriteItemsInput{
		TransactItems: []types.TransactWriteItem{
			{
				Delete: &types.Delete{
					TableName: aws.String(d.emailsTable),
					Key: map[string]types.AttributeValue{
						"email_lower": &types.AttributeValueMemberS{Value: strings.ToLower(user.Email)},
					},
				},
			},
			{
				Delete: &types.Delete{
					TableName: aws.String(d.usersTable),
					Key:       map[string]types.AttributeValue{"id": &types.AttributeValueMemberS{Value: id}},
				},
			},
		},
	})
	return err
}
