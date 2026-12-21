import { createFileRoute } from "@tanstack/react-router";
import { Footer } from "@/components/footer";
import { Closing } from "@/components/home/closing";
import { Faq } from "@/components/home/faq";
import { HOME_FONT_CLASS, HomeStyles } from "@/components/home/styles";
import { Navbar } from "@/components/navbar";
import { RivalPriceTable } from "@/components/price-tables";
import { Pricing } from "@/components/pricing";
import { type Competitor, getCompetitorBySlug } from "@/lib/competitors";
import { PRICING_FAQS } from "@/lib/faqs";
import { breadcrumbJsonLd, canonicalUrl, faqJsonLd, ogMeta } from "@/lib/seo";

const RIVALS = ["profound", "peec-ai", "otterly-ai"]
	.map(getCompetitorBySlug)
	.filter((c): c is Competitor => Boolean(c));

const title = "Pricing — Free, Cloud & White-Label AI Visibility · Elmo";
const description =
	"Elmo is free and open source to self-host, available as managed cloud from $29/mo, and white-label for agencies.";

export const Route = createFileRoute("/pricing")({
	head: () => ({
		meta: [
			{ title },
			{ name: "description", content: description },
			...ogMeta({ title, description, path: "/pricing" }),
		],
		links: [{ rel: "canonical", href: canonicalUrl("/pricing") }],
		scripts: [
			breadcrumbJsonLd([
				{ name: "Home", path: "/" },
				{ name: "Pricing", path: "/pricing" },
			]),
			faqJsonLd(PRICING_FAQS),
		],
	}),
	component: PricingPage,
});

function PricingPage() {
	return (
		<div className={`${HOME_FONT_CLASS} min-h-screen`}>
			<HomeStyles />
			<Navbar />
			<main>
				<Pricing as="h1" />
				<section className="border-b border-zinc-200 bg-white">
					<div className="mx-auto max-w-6xl px-4 py-16 md:px-6 lg:py-20">
						<h2 className="text-3xl font-semibold tracking-tight text-balance text-zinc-950 md:text-4xl">
							How Elmo's Price Compares
						</h2>
						<p className="mt-4 max-w-2xl text-pretty text-zinc-600">
							Entry plans with monthly billing, from each tool's own pricing page. Follow the links for every plan and
							for more alternatives.
						</p>
						<div className="mt-8">
							<RivalPriceTable tools={RIVALS} />
						</div>
					</div>
				</section>
				<Faq items={PRICING_FAQS} />
				<Closing from="marketing-pricing-closing" />
			</main>
			<Footer />
		</div>
	);
}
