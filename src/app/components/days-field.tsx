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
			<CheckboxGroup
				name="days"
				required
				defaultValue={defaultDays.map(String)}
				data-chips=""
				className="grid! grid-cols-7 gap-1.5! sm:gap-2!"
			>
				{ISO_WEEKDAYS.map((day) => (
					<label key={day} className="group h-12! flex-col justify-center gap-1.5 px-1! text-muted">
						<Checkbox value={String(day)} />
						<span aria-hidden="true" className="leading-none">
							{DAY_NAMES[day]?.short}
						</span>
						<span
							aria-hidden="true"
							className="h-0.5 w-1.5 bg-line transition-all group-has-data-checked:w-3.5 group-has-data-checked:bg-add"
						/>
						<span className="sr-only">{DAY_NAMES[day]?.long}</span>
					</label>
				))}
			</CheckboxGroup>
		</Field>
	)
}
