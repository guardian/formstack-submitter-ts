# Formstack Submitter

This lambda receives HTTP POST requests from Frontend and MAPI and sends them on to the Formstack database.

The data comes from reader callout forms submitted on the user interface.

## To test locally

Run the local file: `npm run runlocal`
Ensure to put environment variables `FORMSTACK_URL` and `API_TOKEN` on terminal (or in a git-ignored `.env` file) before running above command.
The `API_TOKEN` fallback is only used when `API_TOKEN_PARAM` is not set; deployed Lambdas always read the token from SSM.

## Formstack API token

The Formstack token is not passed through CloudFormation. It is stored in SSM Parameter Store as a `SecureString` at
`/<Stage>/content-api/formstack-submitter-ts/formstack-api-token` (e.g. `/CODE/content-api/formstack-submitter-ts/formstack-api-token`).
The Lambda receives only the parameter name (`API_TOKEN_PARAM`) and fetches the value at runtime (once per cold start).
The parameter must exist before the stack is deployed and is created/updated out-of-band by an admin, never via the template.

## Formstack integration issues

If the integration with Formstack is broken, it’s likely due to an expired or deactivated access token. Access tokens are linked to users and can be deactivated when users lose access to their accounts.

To resolve this, contact Central Production for Admin access to the Formstack account. The simplest solution is to generate a new access token by creating a new API Application.

Then, update the SSM `SecureString` parameter for each stage (no CloudFormation stack update is needed; new Lambda instances pick up the value on their next cold start, or force one by redeploying).

At the time of writing, this repo uses the same credentials that https://github.com/guardian/targeting uses for authenticating with Formstack. Prefer a dedicated Formstack API application/token for this Lambda; if the token is still shared, coordinate rotation with the targeting owners.
