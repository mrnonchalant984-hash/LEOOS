# Braverton Market payout reconciliation

The payout reconciliation endpoint is authenticated by `CRON_SECRET`, checks the original Paystack transfer reference, amount, NGN currency and recipient code, and only then advances a payout's state. Ambiguous provider outcomes remain `unknown`; they must not be retried as a new transfer until reconciliation or an operator review confirms the outcome.

## GitHub Actions configuration
Set these repository settings before enabling the scheduled workflow:

- Repository variable `BRAVERTON_BASE_URL`: the canonical HTTPS Braverton production origin.
- Repository secret `CRON_SECRET`: exactly the same value configured on the Braverton deployment. Use a long random value; never commit it.

The workflow `.github/workflows/store-payout-reconciliation.yml` runs every 15 minutes and can also be started manually. It uses read-only repository permissions and sends only the secret-bearing request header to the Braverton endpoint. Do not echo the secret in workflow logs.

## Operational safeguards
- Keep `STORE_PAYOUTS_ENABLED` disabled until the dispute guard and payout reconciliation migrations are applied and verified on a recoverable staging database.
- Confirm Paystack transfer verification returns the expected reference, amount, currency and recipient fields for real sandbox transfers.
- Do not re-run a payout initiation when status is `unknown`; verify the original reference first.
- Check the workflow run and endpoint response counts (`checked`, `updated`, `inconclusive`) after activation.
- If the provider returns inconclusive data, leave the payout untouched and investigate; never infer success from an HTTP response alone.
