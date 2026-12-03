const INK = '#111415'
const PAPER = '#eceeef'
const REMOVED = '#f27f74'
const ADDED = '#56c878'

export function BrandMark({ size }: { size: number }) {
	const unit = size / 32
	const bar = {
		position: 'absolute',
		left: unit * 7,
		height: unit * 4,
		borderRadius: unit,
	} as const
	return (
		<div
			style={{ display: 'flex', position: 'relative', width: size, height: size, background: INK }}
		>
			<div style={{ ...bar, top: unit * 10, width: unit * 11, background: REMOVED }} />
			<div style={{ ...bar, top: unit * 18, width: unit * 18, background: ADDED }} />
		</div>
	)
}

export function ShareCard() {
	return (
		<div
			style={{
				display: 'flex',
				flexDirection: 'column',
				justifyContent: 'space-between',
				width: '100%',
				height: '100%',
				padding: 80,
				background: INK,
				color: PAPER,
				fontFamily: 'Geist',
			}}
		>
			<div
				style={{
					display: 'flex',
					alignItems: 'center',
					gap: 22,
					fontFamily: 'Geist Mono',
					fontSize: 38,
					letterSpacing: -1,
				}}
			>
				<div style={{ display: 'flex', flexDirection: 'column', gap: 8, width: 44 }}>
					<div style={{ width: 27, height: 9, borderRadius: 2, background: REMOVED }} />
					<div style={{ width: 44, height: 9, borderRadius: 2, background: ADDED }} />
				</div>
				diffcast
			</div>
			<div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
				<div
					style={{
						display: 'flex',
						flexDirection: 'column',
						fontSize: 128,
						lineHeight: 0.98,
						letterSpacing: -5.76,
					}}
				>
					<span>What changed</span>
					<span>since yesterday.</span>
				</div>
				<div style={{ fontSize: 28, letterSpacing: -0.4, color: '#a0a7ac' }}>
					An eight minute news podcast for developers, from whatever you follow.
				</div>
			</div>
		</div>
	)
}
