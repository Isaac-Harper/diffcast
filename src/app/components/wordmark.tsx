export function Wordmark({ className = '' }: { className?: string }) {
	return (
		<span
			className={`inline-flex items-center gap-[0.52em] font-mono font-semibold tracking-[-0.03em] ${className}`}
		>
			<span aria-hidden="true" className="flex w-[1.3em] flex-col gap-[0.24em]">
				<span className="h-[0.24em] w-[0.8em] rounded-[1px] bg-del" />
				<span className="h-[0.24em] w-full rounded-[1px] bg-add" />
			</span>
			diffcast
		</span>
	)
}
