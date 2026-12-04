import {
	IconBriefcase,
	IconCheck,
	IconExternalLink,
	IconKey,
	IconLanguage,
	IconLogout,
	IconPlus,
	IconRefresh,
	IconSelector,
	IconSettings,
	IconStatusChange,
	IconUser,
} from "@tabler/icons-react";
import { Link } from "@tanstack/react-router";
import { authClient } from "@workspace/lib/auth/client";
import { Avatar, AvatarFallback, AvatarImage } from "@workspace/ui/components/avatar";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@workspace/ui/components/sidebar";
import type { NavItem } from "@/components/nav-main";
import { OrganizationRowIcon } from "@/components/organization-row-icon";
import { useAuth } from "@/hooks/use-auth";
import { useBrandId } from "@/hooks/use-brand-id";
import { useBranding, useDeploymentFeatures, useDeploymentMode } from "@/hooks/use-deployment-features";
import { useOrganizations } from "@/hooks/use-organizations";
import { resetCrispSession } from "@/lib/crisp";
import { organizationTree } from "@/lib/organizations/tree";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { resetPostHog } from "@/lib/posthog";
import { m } from "@/paraglide/messages.js";
import { getLocale, isLocale, type Locale, locales, setLocale } from "@/paraglide/runtime.js";

// Each language is named in itself, so it can be found whatever the current one is.
const LOCALE_NAMES: Record<Locale, string> = { en: "English", de: "Deutsch", "de-CH": "Deutsch (Schweiz)" };

const INLINE_ORGANIZATION_LIMIT = 3;

export function NavUser({
	showOrganizations = true,
	adminItems = [],
}: {
	showOrganizations?: boolean;
	adminItems?: NavItem[];
} = {}) {
	const { user } = useAuth();
	const { isMobile, setOpenMobile } = useSidebar();
	const branding = useBranding();
	const features = useDeploymentFeatures();

	// NavUser only renders inside _authed routes, which redirect to /auth/login
	// when there's no session — so `user` is always present at this point.
	if (!user) return null;

	const isNameEmailSame = user.name?.trim().toLowerCase() === user.email?.trim().toLowerCase();

	const parentDashboard =
		branding?.parentUrl && branding?.parentName ? { url: branding.parentUrl, name: branding.parentName } : null;
	const close = () => setOpenMobile(false);

	return (
		<SidebarMenu>
			<SidebarMenuItem>
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<SidebarMenuButton
								size="lg"
								aria-label={showOrganizations ? m.nav_user_account_and_organizations() : m.nav_user_account()}
								className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground cursor-pointer"
							/>
						}
					>
						<Avatar className="h-8 w-8 rounded-lg">
							<AvatarImage src={user.picture} alt={user.name} />
							<AvatarFallback className="rounded-lg bg-primary/10 text-primary">
								<IconUser className="size-4" />
							</AvatarFallback>
						</Avatar>
						<div className="grid flex-1 text-left text-sm leading-tight">
							<span className="truncate font-medium">{user.name}</span>
							<span className="truncate text-xs">{isNameEmailSame ? m.nav_user_your_account() : user.email}</span>
						</div>
						<IconSelector className="ml-auto size-4" />
					</DropdownMenuTrigger>
					<DropdownMenuContent
						className="w-(--anchor-width) min-w-56 rounded-lg"
						side={isMobile ? "bottom" : "right"}
						align="end"
						sideOffset={4}
					>
						{/* Base UI wires the label to its group, so it has to sit inside one. */}
						<DropdownMenuGroup>
							<DropdownMenuLabel className="p-0 font-normal">
								<div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
									<Avatar className="h-8 w-8 rounded-lg">
										<AvatarImage src={user.picture} alt={user.name} />
										<AvatarFallback className="rounded-lg bg-primary/10 text-primary">
											<IconUser className="size-4" />
										</AvatarFallback>
									</Avatar>
									<div className="grid flex-1 text-left text-sm leading-tight">
										<span className="truncate font-medium">{user.name}</span>
										<span className="truncate text-xs">{isNameEmailSame ? m.nav_user_your_account() : user.email}</span>
									</div>
								</div>
							</DropdownMenuLabel>
						</DropdownMenuGroup>

						{showOrganizations && (
							<>
								<OrganizationSwitcher onNavigate={close} />
								{features?.canCreateOrganizations && (
									<>
										<DropdownMenuSeparator />
										<DropdownMenuItem render={<Link to="/app/new" onClick={close} />} className="cursor-pointer">
											<IconPlus />
											{m.common_new_organization()}
										</DropdownMenuItem>
									</>
								)}
							</>
						)}

						{adminItems.length > 0 && (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuGroup>
									<DropdownMenuLabel className="text-muted-foreground text-xs">{m.common_admin()}</DropdownMenuLabel>
									{adminItems.map((item) => (
										<DropdownMenuItem
											key={item.title}
											render={<Link {...item.link} onClick={close} />}
											className="cursor-pointer"
										>
											{item.icon && <item.icon />}
											{item.title}
										</DropdownMenuItem>
									))}
								</DropdownMenuGroup>
							</>
						)}

						{parentDashboard && (
							<>
								<DropdownMenuSeparator />
								<DropdownMenuGroup>
									<DropdownMenuItem
										render={<a href={parentDashboard.url} target="_blank" rel="noreferrer" />}
										className="cursor-pointer"
									>
										<IconExternalLink />
										{m.nav_user_dashboard({ name: parentDashboard.name })}
									</DropdownMenuItem>
								</DropdownMenuGroup>
							</>
						)}
						<AccountActions onNavigate={close} />
					</DropdownMenuContent>
				</DropdownMenu>
			</SidebarMenuItem>
		</SidebarMenu>
	);
}

function AccountActions({ onNavigate }: { onNavigate: () => void }) {
	const mode = useDeploymentMode();
	const canLogOut = mode !== "demo";
	const canChangePassword = mode === "local" || mode === "cloud";

	return (
		<>
			<DropdownMenuSeparator />
			<DropdownMenuSub>
				<DropdownMenuSubTrigger className="cursor-pointer">
					<IconLanguage />
					{m.nav_user_language()}
				</DropdownMenuSubTrigger>
				<DropdownMenuSubContent>
					<DropdownMenuRadioGroup
						value={getLocale()}
						onValueChange={(value) => {
							if (isLocale(value)) setLocale(value);
						}}
					>
						{locales.map((locale) => (
							<DropdownMenuRadioItem key={locale} value={locale} className="cursor-pointer">
								{LOCALE_NAMES[locale]}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuSubContent>
			</DropdownMenuSub>
			{canChangePassword && (
				<DropdownMenuItem render={<Link to="/change-password" onClick={onNavigate} />} className="cursor-pointer">
					<IconKey />
					{m.common_change_password()}
				</DropdownMenuItem>
			)}
			{canLogOut && (
				<DropdownMenuItem
					className="cursor-pointer"
					onClick={() => {
						authClient.signOut({
							fetchOptions: {
								onSuccess: () => {
									resetPostHog();
									resetCrispSession();
									window.location.href = "/auth/logout";
								},
							},
						});
					}}
				>
					<IconLogout />
					{m.nav_user_log_out()}
				</DropdownMenuItem>
			)}
		</>
	);
}

function OrganizationSwitcher({ onNavigate }: { onNavigate: () => void }) {
	const { data: organizations, isLoading, isFetching, error, refetch } = useOrganizations();
	const currentBrandId = useBrandId({ shouldThrow: false });

	if (organizations.length > INLINE_ORGANIZATION_LIMIT) {
		return (
			<>
				<DropdownMenuSeparator />
				<DropdownMenuItem render={<Link to="/app" onClick={onNavigate} />} className="cursor-pointer">
					<IconStatusChange />
					{m.nav_user_switch_brand()}
				</DropdownMenuItem>
			</>
		);
	}

	return (
		<>
			{organizations.map((organization) => (
				<OrganizationSection
					key={organization.id}
					organization={organization}
					currentBrandId={currentBrandId}
					onNavigate={onNavigate}
				/>
			))}

			{(isLoading || error) && <DropdownMenuSeparator />}
			{isLoading && (
				<DropdownMenuItem disabled>
					<span className="text-muted-foreground">{m.nav_user_loading_organizations()}</span>
				</DropdownMenuItem>
			)}
			{error && (
				<DropdownMenuItem
					className="cursor-pointer"
					closeOnClick={false}
					onClick={() => {
						refetch();
					}}
				>
					<IconRefresh className={isFetching ? "animate-spin" : undefined} />
					{isFetching ? m.nav_user_retrying() : m.nav_user_couldnt_load_your_organizations_retry()}
				</DropdownMenuItem>
			)}
		</>
	);
}

function OrganizationSection({
	organization,
	currentBrandId,
	onNavigate,
}: {
	organization: OrganizationSummary;
	currentBrandId: string | undefined;
	onNavigate: () => void;
}) {
	const { heading, children } = organizationTree(organization);

	return (
		<DropdownMenuGroup aria-label={organization.name}>
			<DropdownMenuSeparator />
			<DropdownMenuItem
				render={<Link {...heading.link} onClick={onNavigate} />}
				aria-label={heading.ariaLabel}
				className="cursor-pointer font-medium"
			>
				<IconBriefcase className="size-4 shrink-0 text-muted-foreground" />
				<span className="truncate">{heading.label}</span>
				<span className="ml-auto flex w-7 shrink-0 justify-center">
					<IconSettings className="size-4 text-muted-foreground" />
				</span>
			</DropdownMenuItem>

			{children.length > 0 && (
				<div className="ml-4 border-l pl-1">
					{children.map((row) => (
						<DropdownMenuItem
							key={row.key}
							render={<Link {...row.link} onClick={onNavigate} />}
							className={row.kind === "brand" ? "cursor-pointer" : "cursor-pointer text-muted-foreground"}
						>
							<OrganizationRowIcon row={row} size="xs" />
							<span className="truncate">{row.label}</span>
							{row.kind === "brand" && row.id === currentBrandId && (
								<span className="ml-auto flex w-7 shrink-0 justify-center">
									<IconCheck className="size-3.5" />
								</span>
							)}
						</DropdownMenuItem>
					))}
				</div>
			)}
		</DropdownMenuGroup>
	);
}
