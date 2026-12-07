/**
 * The role check here is UX only — the boundary is in the server functions and
 * the api-key plugin's own membership check. This page just avoids showing a
 * form that would be refused.
 */
import { IconAlertTriangle, IconCircleCheck, IconKey, IconPlus, IconX } from "@tabler/icons-react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { orgLinkParams } from "@workspace/lib/app-urls";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardTitle } from "@workspace/ui/components/card";
import {
	Combobox,
	ComboboxChip,
	ComboboxChips,
	ComboboxChipsInput,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxItem,
	ComboboxList,
	ComboboxValue,
	useComboboxAnchor,
} from "@workspace/ui/components/combobox";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { Separator } from "@workspace/ui/components/separator";
import { Spinner } from "@workspace/ui/components/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { CopyField } from "@/components/copy-button";
import { DemoModeAlert } from "@/components/demo-mode-alert";
import { RichMessage } from "@/components/rich-message";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { useIsTruncated } from "@/hooks/use-is-truncated";
import { useOrganization } from "@/hooks/use-organizations";
import { API_SCOPES } from "@/lib/api/scopes";
import { trackEvent } from "@/lib/posthog";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";
import {
	type ApiKeyAccess,
	type ApiKeySummary,
	type ApiKeysPageData,
	createApiKeyFn,
	listApiKeysFn,
	revokeApiKeyFn,
} from "@/server/api-keys";

export const Route = createFileRoute("/_authed/app/org/$org/settings/api-keys")({
	loader: ({ context }): Promise<ApiKeysPageData> =>
		listApiKeysFn({ data: { organizationId: context.organization.id } }),
	staticData: { crumb: m.common_api_keys },
	head: pageHead({ description: m.settings_api_keys_issue_and_revoke_api_keys_for }),
	component: ApiKeysSettingsPage,
});

const ACCESS_LABELS: Record<ApiKeyAccess, string> = {
	get read() {
		return m.settings_api_keys_read();
	},
	get write() {
		return m.settings_api_keys_read_write();
	},
};

function formatDate(value: string | null, empty = "—"): string {
	return value
		? new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
		: empty;
}

/** Disabled or past its expiry: either way it no longer authenticates anything. */
function isActive(key: ApiKeySummary): boolean {
	if (!key.enabled) return false;
	return !(key.expiresAt && new Date(key.expiresAt).getTime() < Date.now());
}

/** Why it stopped authenticating: the act somebody took if there was one, the
 * expiry that overtook it otherwise. */
function inactiveReason(key: ApiKeySummary): string {
	return key.enabled ? m.settings_api_keys_expired({ date: formatDate(key.expiresAt) }) : m.settings_api_keys_revoked();
}

function ApiKeysSettingsPage() {
	const { keys, brands, expiryOptions, canManage: isKeyAdmin, organization } = Route.useLoaderData();
	const readOnly = useDeploymentFeatures()?.readOnly ?? false;
	const canManage = isKeyAdmin && !readOnly;
	const linkParams = orgLinkParams(useOrganization());
	const router = useRouter();

	const [creatingOpen, setCreatingOpen] = useState(false);
	const [revokeTarget, setRevokeTarget] = useState<ApiKeySummary | null>(null);
	const [revoking, setRevoking] = useState(false);
	const [revokeError, setRevokeError] = useState<string | null>(null);
	/** Shown once and never again — only the hash is stored. */
	const [issuedKey, setIssuedKey] = useState<string | null>(null);

	async function handleCreated(key: string) {
		setIssuedKey(key);
		setCreatingOpen(false);
		await router.invalidate();
	}

	async function handleRevoke(keyId: string) {
		setRevokeError(null);
		setRevoking(true);
		try {
			await revokeApiKeyFn({ data: { organizationId: organization.id, keyId } });
			setRevokeTarget(null);
			await router.invalidate();
		} catch (err) {
			setRevokeError(err instanceof Error ? err.message : m.settings_api_keys_failed_to_revoke_the_api_key());
		} finally {
			setRevoking(false);
		}
	}

	const brandNames = new Map(brands.map((brand) => [brand.id, brand.name]));
	const active = keys.filter(isActive);
	const inactive = keys.filter((key) => !isActive(key));

	return (
		<div className="max-w-6xl space-y-8">
			<header className="space-y-1">
				<h1 className="text-3xl font-bold">{m.common_api_keys()}</h1>
				<p className="max-w-2xl text-muted-foreground">
					<RichMessage
						message={m.settings_api_keys_description}
						tags={{
							api: (children) => (
								<Link to="/app/org/$org/settings/api" params={linkParams} className="underline underline-offset-4">
									{children}
								</Link>
							),
							mcp: (children) => (
								<Link to="/app/org/$org/settings/mcp" params={linkParams} className="underline underline-offset-4">
									{children}
								</Link>
							),
						}}
					/>
				</p>
			</header>

			{issuedKey && <IssuedKeyCard value={issuedKey} />}

			<DemoModeAlert>{m.settings_api_api_access_is_disabled_in_demo()}</DemoModeAlert>

			{!isKeyAdmin && !readOnly && (
				<Alert className="border-yellow-200 bg-yellow-50 text-yellow-800">
					<IconAlertTriangle />
					<AlertTitle>{m.settings_api_keys_limited_access()}</AlertTitle>
					<AlertDescription className="text-yellow-700">
						{m.settings_api_keys_only_organization_admins_can_issue_or()}
					</AlertDescription>
				</Alert>
			)}

			<section className="space-y-3">
				<div className="flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-lg font-semibold">{m.common_active()}</h2>
					{canManage && (
						<Button type="button" size="sm" onClick={() => setCreatingOpen(true)}>
							<IconPlus className="size-4" />
							{m.settings_api_keys_add_key()}
						</Button>
					)}
				</div>

				{active.length === 0 ? (
					<EmptyKeys
						canManage={canManage}
						readOnly={readOnly}
						hasInactive={inactive.length > 0}
						onCreate={() => setCreatingOpen(true)}
					/>
				) : (
					<KeyTable
						keys={active}
						brandNames={brandNames}
						onRevoke={
							canManage
								? (key) => {
										setRevokeError(null);
										setRevokeTarget(key);
									}
								: undefined
						}
					/>
				)}
			</section>

			{inactive.length > 0 && (
				<section className="space-y-3">
					<div className="space-y-1">
						<h2 className="text-lg font-semibold text-muted-foreground">{m.settings_api_keys_inactive()}</h2>
						<p className="text-sm text-muted-foreground">{m.settings_api_keys_revoked_or_expired_they_no_longer()}</p>
					</div>
					<KeyTable keys={inactive} brandNames={brandNames} inactive />
				</section>
			)}

			<Dialog open={creatingOpen} onOpenChange={setCreatingOpen}>
				<DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-2xl">
					<DialogHeader className="shrink-0">
						<DialogTitle>{m.settings_api_keys_create_a_key()}</DialogTitle>
					</DialogHeader>
					<CreateKeyForm
						organizationId={organization.id}
						brands={brands}
						expiryOptions={expiryOptions}
						onCreated={handleCreated}
						onCancel={() => setCreatingOpen(false)}
					/>
				</DialogContent>
			</Dialog>

			<Dialog
				open={revokeTarget !== null}
				onOpenChange={(open) => {
					if (!open && !revoking) setRevokeTarget(null);
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{m.settings_api_keys_revoke_named({ name: revokeTarget?.name ?? m.settings_api_keys_untitled_key() })}
						</DialogTitle>
						<DialogDescription>{m.settings_api_keys_this_key_will_immediately_and_permanently()}</DialogDescription>
					</DialogHeader>
					{revokeError && (
						<Alert variant="destructive">
							<IconAlertTriangle />
							<AlertDescription>{revokeError}</AlertDescription>
						</Alert>
					)}
					<DialogFooter>
						<Button type="button" variant="outline" disabled={revoking} onClick={() => setRevokeTarget(null)}>
							{m.common_cancel()}
						</Button>
						<Button
							type="button"
							variant="destructive"
							disabled={revoking}
							onClick={() => revokeTarget && handleRevoke(revokeTarget.id)}
						>
							{revoking ? <Spinner /> : null}
							{revoking ? m.settings_api_keys_revoking() : m.settings_api_keys_revoke()}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}

function CreateKeyForm({
	organizationId,
	brands,
	expiryOptions,
	onCreated,
	onCancel,
}: {
	organizationId: string;
	brands: ApiKeysPageData["brands"];
	expiryOptions: readonly number[];
	onCreated: (key: string) => void;
	onCancel: () => void;
}) {
	const [name, setName] = useState("");
	const [access, setAccess] = useState<ApiKeyAccess>("read");
	const [restrictBrands, setRestrictBrands] = useState(false);
	const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
	const [expiresInDays, setExpiresInDays] = useState<string>("never");
	const [creating, setCreating] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleSubmit(event: React.FormEvent) {
		event.preventDefault();
		setError(null);
		setCreating(true);
		try {
			const { key } = await createApiKeyFn({
				data: {
					organizationId,
					name,
					access,
					// Null, not `[]`: unrestricted is the absence of a restriction. The
					// server rejects `[]` rather than reading it as "all".
					brandIds: restrictBrands ? selectedBrands : null,
					expiresInDays: expiresInDays === "never" ? null : Number(expiresInDays),
				},
			});
			trackEvent("api_key_created", { access, restricted: restrictBrands });
			onCreated(key);
		} catch (err) {
			setError(err instanceof Error ? err.message : m.settings_api_keys_failed_to_create_the_api_key());
		} finally {
			setCreating(false);
		}
	}

	return (
		<form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
			<div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-1">
				{error && (
					<Alert variant="destructive">
						<IconAlertTriangle />
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}

				<div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
					<div className="space-y-2">
						<Label htmlFor="key-name">{m.common_name()}</Label>
						<Input
							id="key-name"
							placeholder={m.settings_api_keys_reporting_pipeline()}
							value={name}
							onChange={(event) => setName(event.target.value)}
							required
						/>
					</div>
					<div className="space-y-2">
						<Label htmlFor="key-expiry">{m.settings_api_keys_expires()}</Label>
						<Select
							items={{
								never: m.settings_api_keys_never(),
								...Object.fromEntries(
									expiryOptions.map((days) => [String(days), m.settings_api_keys_in_days({ days })]),
								),
							}}
							value={expiresInDays}
							onValueChange={(value) => setExpiresInDays(value ?? "never")}
						>
							<SelectTrigger id="key-expiry" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="never">{m.settings_api_keys_never()}</SelectItem>
								{expiryOptions.map((days) => (
									<SelectItem key={days} value={String(days)}>
										{m.settings_api_keys_in_days({ days })}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
				</div>

				<Separator />

				<AccessPicker access={access} onAccess={setAccess} />

				<Separator />

				<BrandPicker
					brands={brands}
					restricted={restrictBrands}
					selected={selectedBrands}
					onRestricted={setRestrictBrands}
					onSelected={setSelectedBrands}
				/>
			</div>

			<DialogFooter className="shrink-0 items-center border-t pt-4">
				<Button type="button" variant="outline" disabled={creating} onClick={onCancel}>
					{m.common_cancel()}
				</Button>
				<Button type="submit" disabled={creating}>
					{creating && <Spinner />}
					{creating ? m.settings_api_keys_creating() : m.settings_api_keys_create()}
				</Button>
			</DialogFooter>
		</form>
	);
}

function AccessPicker({ access, onAccess }: { access: ApiKeyAccess; onAccess: (access: ApiKeyAccess) => void }) {
	return (
		<section className="space-y-3">
			<p className="text-sm font-medium">{m.settings_api_keys_access()}</p>
			<Tabs value={access} onValueChange={(value) => onAccess((value ?? "read") as ApiKeyAccess)}>
				<TabsList>
					<TabsTrigger value="read">{ACCESS_LABELS.read}</TabsTrigger>
					<TabsTrigger value="write">{ACCESS_LABELS.write}</TabsTrigger>
				</TabsList>
			</Tabs>
		</section>
	);
}

function BrandPicker({
	brands,
	restricted,
	selected,
	onRestricted,
	onSelected,
}: {
	brands: ApiKeysPageData["brands"];
	restricted: boolean;
	selected: string[];
	onRestricted: (restricted: boolean) => void;
	onSelected: (brandIds: string[]) => void;
}) {
	// Ids are what the key is issued against; the combobox filters and labels
	// them by name.
	const brandIds = brands.map((brand) => brand.id);
	const names = new Map(brands.map((brand) => [brand.id, brand.name]));
	const nameOf = (id: string) => names.get(id) ?? id;

	return (
		<section className="space-y-3">
			<p className="text-sm font-medium">{m.settings_api_keys_brand_access()}</p>
			<Tabs value={restricted ? "custom" : "all"} onValueChange={(value) => onRestricted(value === "custom")}>
				<TabsList>
					<TabsTrigger value="all">{m.settings_api_keys_all_brands()}</TabsTrigger>
					<TabsTrigger value="custom">{m.settings_api_keys_specific_brands()}</TabsTrigger>
				</TabsList>
				<TabsContent value="all" className="pt-1 text-sm text-muted-foreground">
					{m.settings_api_keys_every_brand_in_this_organization_including()}
				</TabsContent>
				<TabsContent value="custom" className="pt-1">
					{brands.length === 0 ? (
						<p className="text-sm text-muted-foreground">{m.settings_api_keys_this_organization_has_no_brands_yet()}</p>
					) : (
						<BrandCombobox brandIds={brandIds} nameOf={nameOf} selected={selected} onSelected={onSelected} />
					)}
				</TabsContent>
			</Tabs>
		</section>
	);
}

function BrandCombobox({
	brandIds,
	nameOf,
	selected,
	onSelected,
}: {
	brandIds: string[];
	nameOf: (id: string) => string;
	selected: string[];
	onSelected: (brandIds: string[]) => void;
}) {
	const anchor = useComboboxAnchor();

	return (
		<Combobox
			multiple
			autoHighlight
			items={brandIds}
			value={selected}
			onValueChange={onSelected}
			itemToStringLabel={nameOf}
		>
			<ComboboxChips ref={anchor}>
				<ComboboxValue>
					{(ids: string[]) => (
						<>
							{ids.map((id) => (
								<ComboboxChip key={id}>{nameOf(id)}</ComboboxChip>
							))}
							<ComboboxChipsInput placeholder={ids.length === 0 ? m.settings_api_keys_search_brands() : undefined} />
						</>
					)}
				</ComboboxValue>
			</ComboboxChips>
			<ComboboxContent anchor={anchor}>
				<ComboboxEmpty>{m.settings_api_keys_no_brands_found()}</ComboboxEmpty>
				<ComboboxList>
					{(id: string) => (
						<ComboboxItem key={id} value={id}>
							{nameOf(id)}
						</ComboboxItem>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}

function IssuedKeyCard({ value }: { value: string }) {
	return (
		<Card className="flex-row flex-wrap items-center justify-between gap-3 border-emerald-500/40 bg-emerald-50/60 px-4 py-3">
			<CardTitle className="flex items-center gap-2 text-emerald-700">
				<IconCircleCheck className="size-5" />
				{m.settings_api_keys_key_created()}
			</CardTitle>
			<CopyField value={value} label={m.settings_api_keys_api_key()} className="max-w-md flex-1" />
		</Card>
	);
}

/** One pill per grant, always in scope order rather than the order the key
 * happens to hold them in. */
function AccessCell({ scopes }: { scopes: readonly string[] }) {
	const held = API_SCOPES.filter((scope) => scopes.includes(scope));
	if (held.length === 0) return <span className="text-muted-foreground">{m.settings_api_keys_no_access()}</span>;

	return (
		<div className="flex flex-wrap gap-1">
			{held.map((scope) => (
				<Badge key={scope} variant="secondary" className="capitalize">
					{scope}
				</Badge>
			))}
		</div>
	);
}

function KeyTable({
	keys,
	brandNames,
	inactive = false,
	onRevoke,
}: {
	keys: ApiKeySummary[];
	brandNames: Map<string, string>;
	inactive?: boolean;
	onRevoke?: (key: ApiKeySummary) => void;
}) {
	return (
		<Card className={cn("gap-0 overflow-hidden py-0", inactive && "bg-muted/40 text-muted-foreground")}>
			{/* Fixed widths so the two tables line up as one grid when stacked. */}
			<Table className="min-w-[58rem] table-fixed [&_td]:px-4 [&_th]:px-4">
				<TableHeader>
					<TableRow className="hover:bg-transparent">
						<TableHead className="w-[22%]">{m.common_name()}</TableHead>
						<TableHead className="w-[10%]">{m.settings_api_keys_key()}</TableHead>
						<TableHead className="w-[14%]">{m.settings_api_keys_access()}</TableHead>
						<TableHead className="w-[12%]">{m.common_brands()}</TableHead>
						<TableHead className="w-[10%]">{m.settings_api_keys_created()}</TableHead>
						<TableHead className="w-[10%]">{m.common_last_used()}</TableHead>
						<TableHead className="w-[15%]">
							{inactive ? m.settings_api_keys_reason() : m.settings_api_keys_expires()}
						</TableHead>
						<TableHead className="w-[7%] text-right">
							<span className="sr-only">{m.settings_api_keys_actions()}</span>
						</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{keys.map((key) => (
						<TableRow key={key.id}>
							<TableCell className={cn("truncate font-medium", !inactive && "text-foreground")}>
								{key.name ?? m.settings_api_keys_untitled_key()}
							</TableCell>
							<TableCell>
								<KeyCell start={key.start} />
							</TableCell>
							<TableCell>
								<AccessCell scopes={key.scopes} />
							</TableCell>
							<TableCell>
								<BrandsCell names={key.brandIds?.map((id) => brandNames.get(id) ?? id) ?? null} />
							</TableCell>
							<TableCell className="whitespace-nowrap">{formatDate(key.createdAt)}</TableCell>
							<TableCell className="whitespace-nowrap">{formatDate(key.lastUsedAt, "Never")}</TableCell>
							<TableCell>
								{inactive ? (
									inactiveReason(key)
								) : (
									<span className="whitespace-nowrap">{formatDate(key.expiresAt, "Never")}</span>
								)}
							</TableCell>
							<TableCell className="text-right">{onRevoke && <RevokeButton onClick={() => onRevoke(key)} />}</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</Card>
	);
}

/** Only the opening characters of a key are kept, so the cell says where the
 * rest went rather than leaving a bare stub. */
function KeyCell({ start }: { start: string | null }) {
	if (!start) return <span className="text-muted-foreground">—</span>;

	return (
		<Tooltip>
			<TooltipTrigger
				render={<code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground" />}
			>
				{start}…
			</TooltipTrigger>
			<TooltipContent className="max-w-xs">{m.settings_api_keys_you_cant_view_a_key_after()}</TooltipContent>
		</Tooltip>
	);
}

/** A key narrowed to several brands names more of them than the column can
 * hold, so the ones it clips are a hover away rather than lost. */
function BrandsCell({ names }: { names: string[] | null }) {
	const { ref, truncated } = useIsTruncated<HTMLSpanElement>();
	const label = names ? names.join(", ") : m.settings_api_keys_all_brands_label();

	return (
		<Tooltip disabled={!truncated}>
			<TooltipTrigger render={<span ref={ref} className="block truncate" />}>{label}</TooltipTrigger>
			<TooltipContent className="max-w-xs">{label}</TooltipContent>
		</Tooltip>
	);
}

/** Icon-only: one row per key, and the action is rare enough that a column of
 * outlined buttons was louder than the keys themselves. */
function RevokeButton({ onClick }: { onClick: () => void }) {
	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
						onClick={onClick}
					>
						<IconX className="size-4" />
						<span className="sr-only">{m.settings_api_keys_revoke()}</span>
					</Button>
				}
			/>
			<TooltipContent>{m.settings_api_keys_revoke_key()}</TooltipContent>
		</Tooltip>
	);
}

function EmptyKeys({
	canManage,
	readOnly,
	hasInactive,
	onCreate,
}: {
	canManage: boolean;
	readOnly: boolean;
	hasInactive: boolean;
	onCreate: () => void;
}) {
	const reason = readOnly
		? m.settings_api_keys_keys_cant_be_issued_in_demo()
		: m.settings_api_keys_an_organization_admin_can_issue_one();

	return (
		<div className="flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-12 text-center">
			<span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
				<IconKey className="size-5" />
			</span>
			<div className="space-y-1">
				<p className="font-medium">
					{hasInactive ? m.settings_api_keys_no_active_api_keys() : m.settings_api_keys_no_api_keys_yet()}
				</p>
				<p className="max-w-sm text-sm text-muted-foreground">
					{canManage ? m.settings_api_keys_issue_one_to_call_the_rest() : reason}
				</p>
			</div>
			{canManage && (
				<Button type="button" onClick={onCreate}>
					<IconPlus className="size-4" />
					{hasInactive ? m.settings_api_keys_create_a_key() : m.settings_api_keys_create_your_first_key()}
				</Button>
			)}
		</div>
	);
}
