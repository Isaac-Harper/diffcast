import { Checkbox, CheckboxGroup } from '@ui-sdk/react/checkbox'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { DAY_NAMES, ISO_WEEKDAYS } from '@/lib/schedule'

export function DaysField({
	defaultDays,
	description,
	labelHidden = false,
}: {
	defaultDays: readonly number[]
	description?: string
	labelHidden?: boolean
}) {
	return (
		<Field>
			<FieldLabel className={labelHidden ? 'sr-only' : undefined}>Days</FieldLabel>
			{description && <FieldDescription>{description}</FieldDescription>}
			<CheckboxGroup name="days" required defaultValue={defaultDays.map(String)} data-chips="">
				{ISO_WEEKDAYS.map((day) => (
					<label
						key={day}
						className="group gap-1.5 text-muted has-data-checked:border-fg has-data-checked:bg-sunken has-data-checked:font-semibold has-data-checked:text-fg has-data-checked:ring-1 has-data-checked:ring-fg"
					>
						<Checkbox value={String(day)} />
						<svg
							viewBox="0 0 16 16"
							aria-hidden="true"
							className="hidden size-3.5 shrink-0 text-add group-has-data-checked:inline"
						>
							<path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" />
						</svg>
						<span aria-hidden="true">{DAY_NAMES[day]?.short}</span>
						<span className="sr-only">{DAY_NAMES[day]?.long}</span>
					</label>
				))}
			</CheckboxGroup>
		</Field>
	)
}
