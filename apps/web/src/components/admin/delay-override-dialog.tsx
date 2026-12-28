import { Button } from "@workspace/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { formatDelayHours } from "@/lib/admin/format";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { updateDelayOverrideFn } from "@/server/admin";
import type { AdminBrandRow } from "@/server/admin-core";

function hoursToTimeUnits(hours: number) {
	return {
		weeks: Math.floor(hours / (7 * 24)),
		days: Math.floor((hours % (7 * 24)) / 24),
		hours: hours % 24,
	};
}

function timeUnitsToHours(units: { weeks: number; days: number; hours: number }) {
	return units.weeks * 7 * 24 + units.days * 24 + units.hours;
}

export function DelayOverrideDialog({
	brand,
	open,
	onOpenChange,
	onUpdate,
}: {
	brand: Pick<AdminBrandRow, "id" | "name" | "delayOverrideHours" | "defaultCadenceHours">;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onUpdate: () => void;
}) {
	const defaultDelayHours = brand.defaultCadenceHours;
	const writeError = useWriteErrorMessage();
	const [timeUnits, setTimeUnits] = useState({ weeks: 0, days: 0, hours: 0 });
	const [isUpdating, setIsUpdating] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const currentDelay = brand.delayOverrideHours ?? defaultDelayHours;

	useEffect(() => {
		if (open) {
			setTimeUnits(hoursToTimeUnits(Math.ceil(currentDelay)));
			setError(null);
		}
	}, [open, currentDelay]);

	const handleUpdateUnit = (unit: keyof typeof timeUnits, value: string) => {
		const numValue = value === "" ? 0 : Math.max(0, Number.parseInt(value, 10) || 0);
		setTimeUnits({ ...timeUnits, [unit]: numValue });
	};

	const handleUpdate = async () => {
		setError(null);
		const totalHours = timeUnitsToHours(timeUnits);
		if (totalHours === 0) {
			setError(m.enter_a_delay());
			return;
		}
		setIsUpdating(true);
		try {
			await updateDelayOverrideFn({ data: { brandId: brand.id, delayOverrideHours: totalHours } });
			onUpdate();
			onOpenChange(false);
		} catch (err) {
			setError(writeError(err, m.could_not_update_delay()));
		} finally {
			setIsUpdating(false);
		}
	};

	const handleClearOverride = async () => {
		setIsUpdating(true);
		setError(null);
		try {
			await updateDelayOverrideFn({ data: { brandId: brand.id, delayOverrideHours: null } });
			onUpdate();
			onOpenChange(false);
		} catch (err) {
			setError(writeError(err, m.could_not_update_delay()));
		} finally {
			setIsUpdating(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogTrigger
				render={
					<Button
						variant="ghost"
						size="icon"
						className="size-8 cursor-pointer text-muted-foreground"
						aria-label={m.configure_run_delay_for({ brandName: brand.name })}
					/>
				}
			>
				<Settings className="h-4 w-4" />
			</DialogTrigger>
			<DialogContent className="max-w-2xl">
				<DialogHeader>
					<DialogTitle>{m.configure_run_delay_for({ brandName: brand.name })}</DialogTitle>
					<DialogDescription>
						{m.run_delay_description({ delay: formatDelayHours(defaultDelayHours) })}
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-4 py-4">
					<div className="space-y-3">
						<Label>{m.custom_delay()}</Label>
						<div className="grid grid-cols-3 gap-4">
							<div className="space-y-2">
								<Label htmlFor="weeks" className="text-xs text-muted-foreground">
									{m.weeks()}
								</Label>
								<Input
									id="weeks"
									type="number"
									min="0"
									value={timeUnits.weeks || ""}
									onChange={(e) => handleUpdateUnit("weeks", e.target.value)}
									disabled={isUpdating}
									placeholder="0"
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="days" className="text-xs text-muted-foreground">
									{m.days()}
								</Label>
								<Input
									id="days"
									type="number"
									min="0"
									value={timeUnits.days || ""}
									onChange={(e) => handleUpdateUnit("days", e.target.value)}
									disabled={isUpdating}
									placeholder="0"
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="hours" className="text-xs text-muted-foreground">
									{m.hours()}
								</Label>
								<Input
									id="hours"
									type="number"
									min="0"
									value={timeUnits.hours || ""}
									onChange={(e) => handleUpdateUnit("hours", e.target.value)}
									disabled={isUpdating}
									placeholder="0"
								/>
							</div>
						</div>
						<p className="text-sm text-muted-foreground">
							{brand.delayOverrideHours === null
								? m.current_delay_default({ delay: formatDelayHours(currentDelay) })
								: m.current_delay_custom({ delay: formatDelayHours(currentDelay) })}
						</p>
						<p className="text-sm text-muted-foreground">
							{m.new_delay({ delay: formatDelayHours(timeUnitsToHours(timeUnits)) })}
						</p>
					</div>
					{error && <p className="text-sm text-destructive">{error}</p>}
				</div>
				<DialogFooter>
					<div className="flex justify-between w-full">
						{brand.delayOverrideHours !== null && (
							<Button variant="outline" onClick={handleClearOverride} disabled={isUpdating} className="cursor-pointer">
								{m.clear_override()}
							</Button>
						)}
						<div className="flex gap-2 ml-auto">
							<Button
								variant="outline"
								onClick={() => onOpenChange(false)}
								disabled={isUpdating}
								className="cursor-pointer"
							>
								{m.cancel()}
							</Button>
							<Button onClick={handleUpdate} disabled={isUpdating} className="cursor-pointer">
								{isUpdating ? m.saving() : m.update()}
							</Button>
						</div>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
