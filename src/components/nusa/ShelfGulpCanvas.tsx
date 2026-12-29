import React, { useEffect, useRef } from "react";

interface Props {
	isHovered: boolean;
	isDropping?: boolean;
}

export const ShelfGulpCanvas: React.FC<Props> = ({ isHovered, isDropping = false }) => {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		let animId: number;
		let shHov = 0,
			shHv = 0,
			shDropT = isDropping ? 0 : -1;
		let shDx = 210,
			shCx = 210,
			shG = 0,
			shGv = 0;
		const PAL = [
			[40, 170, 240],
			[52, 104, 236],
			[104, 78, 222]
		];

		const shCl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
		const shSm = (x: number) => {
			x = shCl(x);
			return x * x * (3 - 2 * x);
		};
		const shMix = (u: number) => {
			u = shCl(u);
			const [a, b, k] = u < 0.5 ? [PAL[0], PAL[1], u * 2] : [PAL[1], PAL[2], (u - 0.5) * 2];
			return a.map((v, i) => Math.round(v + (b[i] - v) * k));
		};
		const shRgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

		let lastTime = performance.now();

		const render = (now: number) => {
			const dt = Math.min(0.05, (now - lastTime) / 1000);
			lastTime = now;

			const targetHot = isHovered ? 1 : 0;
			shHv += (50 * (targetHot - shHov) - 14 * shHv) * dt;
			shHov = shCl(shHov + shHv * dt, 0, 1.04);
			shGv += (-60 * shG - 6 * shGv) * dt;
			shG += shGv * dt;

			if (shDropT >= 0) {
				shDropT += dt * 0.75;
				if (shDropT >= 2) shDropT = -1;
			}

			const W = 420;
			const H = 140;
			ctx.setTransform(2, 0, 0, 2, 0, 0);
			ctx.clearRect(0, 0, W, H);

			const d = shDropT;
			const rise = d >= 0 && d < 1.1 ? Math.sin(shSm(d / 1.1) * Math.PI) : 0;
			const fade = d >= 0 ? (d < 0.9 ? 1 : 1 - shSm((d - 0.9) / 1.1)) : 1;
			const base = (0.26 * shHov + 0.34 * rise) * fade;
			const pool = (0.42 * shHov + 0.28 * rise) * fade;

			if (base > 0.004) {
				const g = ctx.createLinearGradient(0, 0, W, 0);
				g.addColorStop(0, shRgba(PAL[0], base));
				g.addColorStop(0.5, shRgba(PAL[1], base));
				g.addColorStop(1, shRgba(PAL[2], base));
				ctx.fillStyle = g;
				ctx.fillRect(0, 0, W, H);
			}

			const px = d >= 0 ? shDx : shCx;
			if (pool > 0.004) {
				const col = shMix(px / W);
				const R = 170 + 60 * rise;
				const g = ctx.createRadialGradient(px, H + 18, 0, px, H + 18, R);
				g.addColorStop(
					0,
					shRgba(
						col.map((v) => Math.min(255, v + 51)),
						pool
					)
				);
				g.addColorStop(0.55, shRgba(col, pool * 0.45));
				g.addColorStop(1, shRgba(col, 0));
				ctx.fillStyle = g;
				ctx.fillRect(0, 0, W, H);
			}

			ctx.globalCompositeOperation = "destination-in";
			const m = ctx.createLinearGradient(0, H, 0, 0);
			m.addColorStop(0, "#000");
			m.addColorStop(0.42, "rgba(0,0,0,.55)");
			m.addColorStop(0.78, "rgba(0,0,0,.08)");
			m.addColorStop(1, "rgba(0,0,0,0)");
			ctx.fillStyle = m;
			ctx.fillRect(0, 0, W, H);
			ctx.globalCompositeOperation = "source-over";

			animId = requestAnimationFrame(render);
		};

		animId = requestAnimationFrame(render);
		return () => cancelAnimationFrame(animId);
	}, [isHovered, isDropping]);

	return <canvas ref={canvasRef} className="nusa-shelf-canvas" width={840} height={280} />;
};
