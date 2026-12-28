import { Link } from "@tanstack/react-router";
import { CLOUD_ENTRY_PRICE_USD } from "@workspace/config/plans";
import { cloudAppUrl, type ReferralSource } from "@workspace/config/referrals";
import { buttonVariants } from "@workspace/ui/components/button";
import { ArrowRight } from "lucide-react";
import { SELF_HOST_LINK } from "@/lib/self-host-link";

export function CloudOrSelfHost({ from }: { from: ReferralSource }) {
	return (
		<>
			<a href={cloudAppUrl(from)} className={buttonVariants({ size: "sm" })}>
				Start with Cloud
				<ArrowRight className="size-3.5" />
			</a>
			<Link {...SELF_HOST_LINK} className={buttonVariants({ variant: "outline", size: "sm" })}>
				Self-Host Free
			</Link>
		</>
	);
}

export function BlogCloudCallout() {
	return (
		<aside className="mt-14 rounded-md border border-blue-200 bg-blue-50/40 p-6">
			<p className="text-lg font-semibold text-zinc-950">Track How AI Answers Talk About Your Brand</p>
			<p className="mt-2 text-sm leading-relaxed text-zinc-600">
				Elmo is open source. Run it in our cloud from ${CLOUD_ENTRY_PRICE_USD}/mo, or self-host it for free.
			</p>
			<div className="mt-4 flex flex-wrap gap-3">
				<CloudOrSelfHost from="marketing-blog" />
			</div>
		</aside>
	);
}
