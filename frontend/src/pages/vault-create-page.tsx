import { useMemo, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { Client as FactoryClient } from "@astral/treasury-factory"
import { useAddress, useKitActions } from "@stellar-wallets-kit/react"
import { ArrowLeft, LoaderCircle, Plus, Trash2 } from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  formatAddress,
  getTreasuryConfig,
  isValidStellarAccount,
} from "@/lib/treasury"
import { registerVault, type VaultMember } from "@/lib/vault-api"

type MemberDraft = VaultMember
type SubmissionPhase = "idle" | "creating" | "registering"

function createRandomSalt() {
  return crypto.getRandomValues(new Uint8Array(32))
}

export function VaultCreatePage() {
  const address = useAddress()
  const { signTransaction } = useKitActions()
  const navigate = useNavigate()
  const config = useMemo(() => getTreasuryConfig(), [])
  const [name, setName] = useState("")
  const [creatorName, setCreatorName] = useState("Vault creator")
  const [members, setMembers] = useState<MemberDraft[]>([])
  const [thresholdInput, setThresholdInput] = useState("1")
  const [phase, setPhase] = useState<SubmissionPhase>("idle")
  const [error, setError] = useState<string | null>(null)
  const [registrationFailure, setRegistrationFailure] = useState<{
    contractId: string
    transactionHash: string
  } | null>(null)

  const displayedMembers = [
    ...(address
      ? [
          {
            member: { address, name: creatorName, role: "admin" as const },
            index: null,
            isCreator: true,
          },
        ]
      : []),
    ...members
      .map((member, index) => ({ member, index, isCreator: false }))
      .filter(({ member }) => member.address !== address),
  ]
  const validMembers = displayedMembers
    .map(({ member }) => member)
    .filter(
      (member) =>
        isValidStellarAccount(member.address) && member.name.trim().length > 0
    )
  const hasDuplicateMembers =
    new Set(validMembers.map((member) => member.address.trim())).size !==
    validMembers.length
  const selectedThreshold = Number(thresholdInput)
  const creatorIsMember =
    !!address &&
    validMembers.some((member) => member.address.trim() === address)
  const canSubmit =
    !!address &&
    config.isFactoryConfigured &&
    config.network === "testnet" &&
    name.trim().length > 0 &&
    validMembers.length === displayedMembers.length &&
    !hasDuplicateMembers &&
    creatorIsMember &&
    Number.isInteger(selectedThreshold) &&
    selectedThreshold >= 1 &&
    selectedThreshold <= validMembers.length &&
    registrationFailure === null &&
    phase === "idle"

  function updateMember(index: number, patch: Partial<MemberDraft>) {
    setMembers((current) =>
      current.map((member, memberIndex) =>
        memberIndex === index ? { ...member, ...patch } : member
      )
    )
  }

  function updateDisplayedMember(
    index: number | null,
    isCreator: boolean,
    patch: Partial<MemberDraft>
  ) {
    if (isCreator) {
      if (patch.name !== undefined) setCreatorName(patch.name)
      return
    }
    if (index !== null) updateMember(index, patch)
  }

  function addMember() {
    if (displayedMembers.length >= 100) return
    setMembers((current) => [
      ...current,
      { address: "", name: "", role: "signer" },
    ])
  }

  function removeMember(index: number) {
    setMembers((current) =>
      current.filter((_, memberIndex) => memberIndex !== index)
    )
  }

  async function createVault() {
    setError(null)
    setRegistrationFailure(null)
    if (!canSubmit || !address) {
      setError(
        "Connect a Testnet wallet, configure the factory, and complete valid member and threshold details."
      )
      return
    }

    const normalizedMembers = validMembers.map((member) => ({
      ...member,
      address: member.address.trim(),
      name: member.name.trim(),
    }))
    const factory = new FactoryClient({
      contractId: config.factoryId,
      rpcUrl: config.rpcUrl,
      networkPassphrase: config.networkPassphrase,
      publicKey: address,
      signTransaction: async (xdr, options) => {
        const result = await signTransaction(xdr, {
          address: options?.address ?? address,
          networkPassphrase:
            options?.networkPassphrase ?? config.networkPassphrase,
        })
        return {
          signedTxXdr: result.signedTxXdr,
          signerAddress: result.signerAddress,
        }
      },
    })

    setPhase("creating")
    let contractId: string
    let transactionHash: string
    try {
      const transaction = await factory.create_vault({
        creator: address,
        salt: createRandomSalt(),
        members: normalizedMembers.map((member) => member.address),
        threshold: selectedThreshold,
      })
      if (transaction.result.isErr()) {
        throw new Error(
          `Factory rejected the vault: ${transaction.result.unwrapErr().message}`
        )
      }
      const sent = await transaction.signAndSend()
      if (sent.result.isErr()) {
        throw new Error(
          `Factory rejected the vault: ${sent.result.unwrapErr().message}`
        )
      }
      contractId = sent.result.unwrap()
      transactionHash =
        sent.sendTransactionResponse?.hash ??
        sent.getTransactionResponse?.txHash ??
        ""
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Vault creation failed before confirmation."
      )
      setPhase("idle")
      return
    }

    if (!transactionHash) {
      setRegistrationFailure({ contractId, transactionHash: "" })
      setError(
        "Vault creation was confirmed, but the transaction hash was not returned. Keep the vault contract ID and contact support to register it."
      )
      setPhase("idle")
      return
    }

    setPhase("registering")
    try {
      await registerVault({
        name: name.trim(),
        contractId,
        creator: address,
        transactionHash,
        threshold: selectedThreshold,
        members: normalizedMembers,
      })
      navigate(`/vaults/${contractId}`, { replace: true })
    } catch (registryError) {
      setRegistrationFailure({ contractId, transactionHash })
      setError(
        registryError instanceof Error
          ? registryError.message
          : "The vault was created on-chain but could not be added to the registry."
      )
    } finally {
      setPhase("idle")
    }
  }

  async function retryRegistryRegistration() {
    if (!registrationFailure || !address) return
    setError(null)
    setPhase("registering")
    try {
      await registerVault({
        name: name.trim(),
        contractId: registrationFailure.contractId,
        creator: address,
        transactionHash: registrationFailure.transactionHash,
        threshold: selectedThreshold,
        members: validMembers.map((member) => ({
          ...member,
          address: member.address.trim(),
          name: member.name.trim(),
        })),
      })
      navigate(`/vaults/${registrationFailure.contractId}`, { replace: true })
    } catch (registryError) {
      setError(
        registryError instanceof Error
          ? registryError.message
          : "The vault could not be added to the registry."
      )
    } finally {
      setPhase("idle")
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="mb-3 -ml-2"
          render={<Link to="/vault" />}
        >
          <ArrowLeft className="mr-1.5 size-4" />
          Back to vaults
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">
            Create a vault
          </h1>
          <Badge variant="secondary">Stellar Testnet</Badge>
        </div>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          Deploy a member-governed treasury with an approval threshold. Members
          and the approval threshold are set when the vault is created.
        </p>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertTitle>
            {registrationFailure
              ? "Vault created; registry update failed"
              : "Vault creation failed"}
          </AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{error}</p>
            {registrationFailure && (
              <div className="font-mono text-xs break-all">
                <p>Vault: {registrationFailure.contractId}</p>
                <p>Transaction: {registrationFailure.transactionHash}</p>
                {registrationFailure.transactionHash && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-3 font-sans"
                    disabled={phase !== "idle"}
                    onClick={() => void retryRegistryRegistration()}
                  >
                    {phase === "registering" && (
                      <LoaderCircle className="mr-2 size-4 animate-spin" />
                    )}
                    Retry registry registration
                  </Button>
                )}
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}

      {!address && (
        <Alert>
          <AlertTitle>Connect a wallet to continue</AlertTitle>
          <AlertDescription>
            Connect your Stellar Testnet wallet using the button in the
            navigation bar. The connected account must be one of the vault
            members.
          </AlertDescription>
        </Alert>
      )}

      {!config.isFactoryConfigured && (
        <Alert variant="destructive">
          <AlertTitle>Vault factory is not configured</AlertTitle>
          <AlertDescription>
            Set VITE_TREASURY_FACTORY_ID to the deployed factory contract ID
            before creating vaults.
          </AlertDescription>
        </Alert>
      )}

      {config.network !== "testnet" && (
        <Alert variant="destructive">
          <AlertTitle>Vault factory deployment is Testnet-only</AlertTitle>
          <AlertDescription>
            The factory has not been deployed on the selected network. Switch
            the app configuration to Testnet to create vaults.
          </AlertDescription>
        </Alert>
      )}

      <div className="w-full">
        <Card>
          <CardHeader>
            <CardTitle>Vault details</CardTitle>
            <CardDescription>
              Configure the vault name, members, and approval quorum.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="vault-name">Vault name</Label>
              <Input
                id="vault-name"
                maxLength={80}
                placeholder="e.g. Community Treasury"
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={
                  phase !== "idle" ||
                  registrationFailure !== null ||
                  displayedMembers.length >= 100
                }
              />
              <p className="text-xs text-muted-foreground">
                This display name is stored in the Astral registry.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="vault-threshold">Approval requirement</Label>
              <Select
                value={thresholdInput}
                onValueChange={(value) => value && setThresholdInput(value)}
                disabled={phase !== "idle" || registrationFailure !== null}
              >
                <SelectTrigger id="vault-threshold" className="w-full">
                  <SelectValue placeholder="Choose approval threshold" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from(
                    { length: displayedMembers.length },
                    (_, index) => index + 1
                  ).map((threshold) => (
                    <SelectItem key={threshold} value={String(threshold)}>
                      {threshold} of {displayedMembers.length}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Choose how many of the {displayedMembers.length} configured
                members must approve each withdrawal.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <Label>Authorized members</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    All members can approve withdrawals. Names and role labels
                    are informational only.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addMember}
                  disabled={phase !== "idle" || registrationFailure !== null}
                >
                  <Plus className="mr-1.5 size-3.5" />
                  Add member
                </Button>
              </div>

              <div className="space-y-3">
                {displayedMembers.map(
                  ({ member, index, isCreator }, displayIndex) => (
                    <div
                      key={isCreator ? `creator-${address}` : `member-${index}`}
                      className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_130px_36px]"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor={`member-name-${displayIndex}`}>
                          Name
                        </Label>
                        <Input
                          id={`member-name-${displayIndex}`}
                          placeholder="Member name"
                          value={member.name}
                          onChange={(event) =>
                            updateDisplayedMember(index, isCreator, {
                              name: event.target.value,
                            })
                          }
                          disabled={
                            phase !== "idle" || registrationFailure !== null
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`member-address-${displayIndex}`}>
                          Stellar address
                        </Label>
                        <Input
                          id={`member-address-${displayIndex}`}
                          placeholder="G..."
                          value={member.address}
                          aria-invalid={
                            member.address.length > 0 &&
                            !isValidStellarAccount(member.address)
                          }
                          onChange={(event) =>
                            updateDisplayedMember(index, isCreator, {
                              address: event.target.value,
                            })
                          }
                          disabled={
                            phase !== "idle" ||
                            isCreator ||
                            registrationFailure !== null
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`member-role-${displayIndex}`}>
                          Role label
                        </Label>
                        <Select
                          value={member.role}
                          onValueChange={(value) =>
                            value &&
                            updateDisplayedMember(index, isCreator, {
                              role: value as MemberDraft["role"],
                            })
                          }
                          disabled={
                            phase !== "idle" ||
                            isCreator ||
                            registrationFailure !== null
                          }
                        >
                          <SelectTrigger
                            id={`member-role-${displayIndex}`}
                            className="w-full"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">Admin</SelectItem>
                            <SelectItem value="treasurer">Treasurer</SelectItem>
                            <SelectItem value="signer">Signer</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove member ${displayIndex + 1}`}
                          onClick={() => index !== null && removeMember(index)}
                          disabled={
                            phase !== "idle" ||
                            registrationFailure !== null ||
                            isCreator ||
                            members.length === 0
                          }
                        >
                          <Trash2 className="size-4 text-muted-foreground" />
                        </Button>
                      </div>
                      {member.address === address && address && (
                        <p className="text-xs text-muted-foreground sm:col-span-4">
                          Connected creator: {formatAddress(address)}
                        </p>
                      )}
                    </div>
                  )
                )}
              </div>
              {displayedMembers.some(
                ({ member }) =>
                  member.address.length > 0 &&
                  !isValidStellarAccount(member.address)
              ) && (
                <p className="text-xs text-destructive">
                  Each member address must be a valid Stellar account public
                  key.
                </p>
              )}
              {hasDuplicateMembers && (
                <p className="text-xs text-destructive">
                  Each Stellar account can only be added once.
                </p>
              )}
            </div>

            <div className="space-y-3 border-t border-border pt-4">
              <h2 className="text-sm font-semibold">Vault Summary</h2>
              <ReviewRow
                label="Members"
                value={`${validMembers.length} configured`}
              />
              <ReviewRow
                label="Approval threshold"
                value={`${selectedThreshold} of ${validMembers.length}`}
              />
              <ReviewRow label="Network" value="Stellar Testnet" />
              <div className="rounded-lg bg-info-container px-3 py-2.5 text-xs leading-relaxed text-on-info-container">
                Member addresses and approval threshold are enforced by the
                vault contract. Roles and names are registry labels.
              </div>
              <Button
                className="h-9 w-full"
                onClick={() => void createVault()}
                disabled={!canSubmit}
              >
                {phase !== "idle" && (
                  <LoaderCircle className="mr-2 size-4 animate-spin" />
                )}
                {phase === "creating"
                  ? "Confirm in wallet..."
                  : phase === "registering"
                    ? "Registering vault..."
                    : "Review & Create Vault"}
              </Button>
              {address && !creatorIsMember && (
                <p className="text-xs text-destructive">
                  The connected account must be included as a vault member.
                </p>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">
                Creating a vault submits a transaction to Stellar. Its name and
                member labels are registered after deployment succeeds.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}

function ReviewRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? "font-mono text-xs" : "font-medium"}>
        {value}
      </span>
    </div>
  )
}
