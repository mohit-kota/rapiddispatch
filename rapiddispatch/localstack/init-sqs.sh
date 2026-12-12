#!/bin/sh
set -eu
awslocal sqs create-queue --region ap-south-1 --queue-name rapiddispatch-notifications-dlq \
  --attributes MessageRetentionPeriod=1209600
awslocal sqs create-queue --region ap-south-1 --queue-name rapiddispatch-notifications \
  --attributes '{"VisibilityTimeout":"90","ReceiveMessageWaitTimeSeconds":"10","RedrivePolicy":"{\"deadLetterTargetArn\":\"arn:aws:sqs:ap-south-1:000000000000:rapiddispatch-notifications-dlq\",\"maxReceiveCount\":\"5\"}"}'

# Keep hosted-demo messages separate from the fully local app's queue.
awslocal sqs create-queue --region ap-south-1 --queue-name rapiddispatch-hosted-notifications-dlq \
  --attributes MessageRetentionPeriod=1209600
awslocal sqs create-queue --region ap-south-1 --queue-name rapiddispatch-hosted-notifications \
  --attributes '{"VisibilityTimeout":"90","ReceiveMessageWaitTimeSeconds":"10","RedrivePolicy":"{\"deadLetterTargetArn\":\"arn:aws:sqs:ap-south-1:000000000000:rapiddispatch-hosted-notifications-dlq\",\"maxReceiveCount\":\"5\"}"}'
