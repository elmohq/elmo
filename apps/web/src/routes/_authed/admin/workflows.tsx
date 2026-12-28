import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/admin/workflows")({
	beforeLoad: () => {
		throw redirect({ to: "/admin/brands", replace: true });
	},
});
