import { cn } from "@workspace/ui/lib/utils";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { type DateBucket, draggedRange } from "@/lib/chart-buckets";

/** Pixels between the chart's edges and its plot, whose first and last points sit on the plot's sides. */
interface PlotInsets {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

/** How far the pointer has to travel before a press is a drag rather than an unsteady click. */
const MIN_DRAG_PX = 8;

/**
 * Wraps a chart so that dragging across its points picks out the days between them.
 * It works from the pointer's position instead of the chart library's own events, which can
 * arrive after the release, and keeps the drag's state out of the chart so shading never redraws it.
 */
export function ChartRangeSelect({
	buckets,
	insets,
	onSelect,
	className,
	children,
}: {
	/** The chart's points, evenly spaced from the left of the plot to the right. */
	buckets: DateBucket[];
	insets: PlotInsets;
	/** Dragging does nothing without it. */
	onSelect: ((range: DateBucket) => void) | undefined;
	className?: string;
	children: ReactNode;
}) {
	const [selection, setSelection] = useState<{ from: number; to: number } | null>(null);
	const stopDrag = useRef<(() => void) | null>(null);
	const dragged = useRef(false);
	useEffect(() => () => stopDrag.current?.(), []);

	const lastIndex = Math.max(1, buckets.length - 1);
	const insetX = insets.left + insets.right;

	const startDrag = (event: MouseEvent<HTMLElement>) => {
		dragged.current = false;
		// The chart itself is an SVG; anything else in here is a tooltip, whose text can be selected.
		if (!onSelect || event.button !== 0 || event.ctrlKey || !(event.target as Element).closest("svg")) return;
		stopDrag.current?.();

		const surface = event.currentTarget;
		const startX = event.clientX;
		const indexAt = (clientX: number) => {
			const { left, width } = surface.getBoundingClientRect();
			const fraction = (clientX - left - insets.left) / (width - insetX);
			return Math.round(Math.min(1, Math.max(0, fraction)) * (buckets.length - 1));
		};
		const anchor = indexAt(startX);
		const track = (clientX: number) => {
			if (Math.abs(clientX - startX) >= MIN_DRAG_PX) dragged.current = true;
			const current = indexAt(clientX);
			return dragged.current && current !== anchor ? { from: anchor, to: current } : null;
		};

		// On the window, because a drag to the newest or oldest point is often released past the chart's edge.
		const listeners = new AbortController();
		const { signal } = listeners;
		stopDrag.current = () => listeners.abort();
		window.addEventListener(
			"mousemove",
			(move) => {
				// A context menu or another window can swallow the release.
				const released = (move.buttons & 1) === 0;
				if (released) listeners.abort();
				setSelection(released ? null : track(move.clientX));
			},
			{ signal },
		);
		window.addEventListener(
			"mouseup",
			(release) => {
				listeners.abort();
				setSelection(null);
				const picked = track(release.clientX);
				const range = picked && draggedRange(buckets, picked.from, picked.to);
				if (range) onSelect(range);
			},
			{ signal },
		);
	};

	return (
		<figure
			className={cn(
				"relative",
				onSelect && "cursor-crosshair select-none [&_svg:focus:not(:focus-visible)]:outline-none",
				className,
			)}
			onMouseDown={startDrag}
			// A drag ends in a click, which would pin the chart's tooltip open.
			onClickCapture={(event) => {
				if (dragged.current) event.stopPropagation();
				dragged.current = false;
			}}
		>
			{children}
			{selection && (
				<div
					className="pointer-events-none absolute bg-foreground/8"
					style={{
						top: insets.top,
						bottom: insets.bottom,
						left: `calc(${insets.left}px + (100% - ${insetX}px) * ${Math.min(selection.from, selection.to) / lastIndex})`,
						width: `calc((100% - ${insetX}px) * ${Math.abs(selection.to - selection.from) / lastIndex})`,
					}}
				/>
			)}
		</figure>
	);
}
