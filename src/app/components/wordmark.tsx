export function Wordmark({ className = '' }: { className?: string }) {
	return (
		<span
			className={`inline-flex items-center gap-[0.6em] font-mono font-semibold tracking-[-0.03em] ${className}`}
		>
			<span aria-hidden="true" className="flex w-[1em] flex-col gap-[0.2em]">
				<span className="h-[0.2em] w-[62%] rounded-[1px] bg-del" />
				<span className="h-[0.2em] w-full rounded-[1px] bg-add" />
			</span>
			diffcast
		</span>
	)
}
