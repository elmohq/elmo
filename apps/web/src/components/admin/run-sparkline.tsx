const HEIGHT = 24;
const STEP = 4;
const BAR = 3;

/** Decorative: the run count beside it says the same thing in words. */
export function RunSparkline({ runs }: { runs: number[] }) {
	const peak = Math.max(...runs, 1);
	return (
		<svg width={runs.length * STEP} height={HEIGHT} aria-hidden="true" className="shrink-0">
			{runs.map((count, step) => {
				const height = count === 0 ? 1 : Math.max(2, (count / peak) * HEIGHT);
				return (
					<rect
						key={step}
						x={step * STEP}
						y={HEIGHT - height}
						width={BAR}
						height={height}
						rx={1}
						className={count === 0 ? "fill-muted-foreground/30" : "fill-violet-500"}
					/>
				);
			})}
		</svg>
	);
}
