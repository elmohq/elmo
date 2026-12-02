import { getModelMeta } from "@workspace/config/models";
import { Button } from "@workspace/ui/components/button";
import { PlatformPicker } from "@/components/platform-picker";
import { WriteErrorMessage } from "@/components/write-error-message";
import { m } from "@/paraglide/messages.js";
import type { OnboardingPlatformState } from "@/server/platform-picks";

interface PlatformSelectionStepProps {
	state: NonNullable<OnboardingPlatformState>;
	selected: Set<string>;
	onSelectedChange: (next: Set<string>) => void;
	disabled: boolean;
	error?: string;
	onBack: () => void;
	onSubmit: () => void;
	submitLabel: string;
}

/**
 * The platform step every brand-creation flow shares: which platforms the new
 * brand is tracked on, within what the plan sells. Picking here rather than
 * accepting the plan defaults matters because the first cycle starts as soon as
 * the brand exists — a set corrected afterwards has already been paid for.
 */
export function PlatformSelectionStep({
	state,
	selected,
	onSelectedChange,
	disabled,
	error,
	onBack,
	onSubmit,
	submitLabel,
}: PlatformSelectionStepProps) {
	const limit = state.platformPicks;
	const locked = state.available.length === 1;
	const onlyOption = state.available[0];

	return (
		<div className="space-y-4">
			<p className="text-sm text-muted-foreground">
				{locked && onlyOption
					? m.platform_selection_step_your_plan_includes_tracking_you_can({
							label: getModelMeta(onlyOption.model).label,
						})
					: m.platform_selection_step_your_plan_tracks_up_to_platform({ limit })}
			</p>

			<PlatformPicker
				options={state.available}
				selected={selected}
				onSelectedChange={onSelectedChange}
				limit={limit}
				disabled={disabled || locked}
				className="sm:grid-cols-1 lg:grid-cols-1"
			/>

			{!locked && (
				<p className="text-xs text-muted-foreground">
					{selected.size === 0
						? m.platform_selection_step_pick_at_least_one_platform()
						: m.platform_selection_step_of_selected({ size: selected.size, limit })}
				</p>
			)}

			{error && (
				<p className="text-sm text-destructive">
					<WriteErrorMessage message={error} />
				</p>
			)}

			<div className="flex gap-2">
				<Button type="button" variant="outline" onClick={onBack} disabled={disabled}>
					{m.platform_selection_step_back()}
				</Button>
				<Button type="button" className="flex-1" onClick={onSubmit} disabled={disabled || selected.size === 0}>
					{submitLabel}
				</Button>
			</div>
		</div>
	);
}
