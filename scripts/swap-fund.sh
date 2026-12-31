#!/usr/bin/env bash
set -euo pipefail

NETWORK="testnet"
USDC="USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
EURC="EURC:GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO"
ACCOUNTS=(alice bob carol dave eve frank grace)

# Strict-send amounts and minimum receive amounts are expressed in stroops.
SEND_AMOUNT=1000000000 # 100 XLM
MIN_RECEIVE=1          # 0.0000001 destination tokens

swap_to_asset() {
  local acct="$1"
  local asset="$2"
  local path_asset="${3:-}"
  local destination unsigned_xdr signed_xdr

  destination=$(stellar keys public-key "$acct" -q)
  echo "  -> swapping 100 XLM to ${asset%%:*} for $acct"

  local -a tx_args=(
    stellar tx new path-payment-strict-send
    --source-account "$acct"
    --send-asset native
    --send-amount "$SEND_AMOUNT"
    --destination "$destination"
    --dest-asset "$asset"
    --dest-min "$MIN_RECEIVE"
    --build-only
    --network "$NETWORK"
    -q
  )
  if [[ -n "$path_asset" ]]; then
    tx_args+=(--path "$path_asset")
  fi

  unsigned_xdr=$("${tx_args[@]}")
  signed_xdr=$(printf '%s\n' "$unsigned_xdr" \
    | stellar tx sign --sign-with-key "$acct" --network "$NETWORK" -q)
  printf '%s\n' "$signed_xdr" | stellar tx send --network "$NETWORK"
}

for acct in "${ACCOUNTS[@]}"; do
  echo "=== $acct ($NETWORK) ==="
  swap_to_asset "$acct" "$USDC"
  # Route EURC through USDC on the Testnet path payment.
  swap_to_asset "$acct" "$EURC" "$USDC"
done
