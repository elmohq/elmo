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
	onUpdate,
}: {
	brand: Pick<AdminBrandRow, "id" | "name" | "delayOverrideHours" | "defaultCadenceHours">;
	onUpdate: () => void;
}) {
	const defaultDelayHours = brand.defaultCadenceHours;
	const [open, setOpen] = useState(false);
	const writeError = useWriteErrorMessage();
	const [timeUnits, setTimeUnits] = useState({ weeks: 0, days: 0, hours: 0 });
	const [isUpdating, setIsUpdating] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const currentDelay = brand.delayOverrideHours ?? defaultDelayHours;

	useEffect(() => {
		if (open) {
			setTimeUnits(hoursToTimeUnits(currentDelay));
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
			setError("Please enter a delay value");
			return;
		}
		if (totalHours < 1) {
			setError("Delay must be at least 1 hour");
			return;
		}
		setIsUpdating(true);
		try {
			await updateDelayOverrideFn({ data: { brandId: brand.id, delayOverrideHours: totalHours } });
			onUpdate();
			setOpen(false);
		} catch (err) {
			setError(writeError(err, "Failed to update"));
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
			setOpen(false);
		} catch (err) {
			setError(writeError(err, "Failed to clear override"));
		} finally {
			setIsUpdating(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button
						variant="ghost"
						size="icon"
						className="size-8 cursor-pointer text-muted-foreground"
						aria-label={`Configure Job Delay for ${brand.name}`}
					/>
				}
			>
				<Settings className="h-4 w-4" />
			</DialogTrigger>
			<DialogContent className="max-w-2xl">
				<DialogHeader>
					<DialogTitle>Configure Job Delay for {brand.name}</DialogTitle>
					<DialogDescription>
						Set a custom delay for how often prompt jobs run. Default is {formatDelayHours(defaultDelayHours)}.
					</DialogDescription>
				</DialogHeader>
				<div className="space-y-4 py-4">
					<div className="space-y-3">
						<Label>Custom Delay</Label>
						<div className="grid grid-cols-3 gap-4">
							<div className="space-y-2">
								<Label htmlFor="weeks" className="text-xs text-muted-foreground">
									Weeks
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
									Days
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
									Hours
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
							Current: <strong>{formatDelayHours(currentDelay)}</strong>
							{brand.delayOverrideHours !== null && " (custom)"}
							{brand.delayOverrideHours === null && " (default)"}
						</p>
						<p className="text-sm text-muted-foreground">
							Total: <strong>{formatDelayHours(timeUnitsToHours(timeUnits))}</strong>
						</p>
					</div>
					{error && <p className="text-sm text-destructive">{error}</p>}
				</div>
				<DialogFooter>
					<div className="flex justify-between w-full">
						{brand.delayOverrideHours !== null && (
							<Button variant="outline" onClick={handleClearOverride} disabled={isUpdating} className="cursor-pointer">
								Clear Override
							</Button>
						)}
						<div className="flex gap-2 ml-auto">
							<Button variant="outline" onClick={() => setOpen(false)} disabled={isUpdating} className="cursor-pointer">
								Cancel
							</Button>
							<Button onClick={handleUpdate} disabled={isUpdating} className="cursor-pointer">
								{isUpdating ? "Updating..." : "Update"}
							</Button>
						</div>
					</div>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
