#!/usr/bin/env bash
set -euo pipefail

NETWORK="testnet"

ASSETS=(
  "USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
  "EURC:GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO"
)
ACCOUNTS=(alice bob carol dave eve frank grace)

for acct in "${ACCOUNTS[@]}"; do
  echo "=== $acct ($NETWORK) ==="
  stellar keys generate "$acct" --network "$NETWORK" --fund -q 2>/dev/null || true

  for asset in "${ASSETS[@]}"; do
    echo "  -> $asset"

    unsigned_xdr=$(
      stellar tx new change-trust \
        --source-account "$acct" \
        --line "$asset" \
        --build-only \
        --network "$NETWORK" \
        -q
    )

    signed_xdr=$(
      printf '%s\n' "$unsigned_xdr" \
        | stellar tx sign --sign-with-key "$acct" --network "$NETWORK" -q
    )

    printf '%s\n' "$signed_xdr" \
      | stellar tx send --network "$NETWORK" -q \
      || echo "     [warn] send failed (may already have trustline or insufficient XLM)"
  done
done
```[cite: 6]
