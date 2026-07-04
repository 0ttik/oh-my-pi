import { describe, expect, it } from "bun:test";
import { resolveTableGrids } from "../src/markit/converters/pdf/grid";
import type { Segment, TextBox } from "../src/markit/converters/pdf/types";

function textBox(id: string, text: string, cx: number, cy: number): TextBox {
	return {
		id,
		text,
		bounds: {
			left: cx - 8,
			right: cx + 8,
			top: cy + 4,
			bottom: cy - 4,
		},
		pageNumber: 1,
		fontSize: 10,
		isBold: false,
	};
}

function gridSegments(xLines: number[], yLines: number[]): Segment[] {
	const xMin = Math.min(...xLines);
	const xMax = Math.max(...xLines);
	const yMin = Math.min(...yLines);
	const yMax = Math.max(...yLines);
	return [
		...yLines.map((y, idx) => ({ id: `h${idx}`, x1: xMin, y1: y, x2: xMax, y2: y })),
		...xLines.map((x, idx) => ({ id: `v${idx}`, x1: x, y1: yMin, x2: x, y2: yMax })),
	];
}

describe("PDF table grid detection", () => {
	it("leaves over-wide vector diagram text unconsumed instead of building a table", () => {
		const xLines = Array.from({ length: 28 }, (_, idx) => 40 + idx * 18);
		const yLines = [320, 280, 240];
		const textBoxes = [
			textBox("label-a", "Bedroom", 49, 300),
			textBox("label-b", "Bath", 211, 300),
			textBox("label-c", "Kitchen", 445, 260),
		];

		const result = resolveTableGrids(1, textBoxes, gridSegments(xLines, yLines));

		expect(result.grids).toEqual([]);
		expect(result.consumedIds).toEqual([]);
	});

	it("leaves huge vector-plan grids unconsumed when sparse labels span the candidate area", () => {
		const xLines = Array.from({ length: 26 }, (_, idx) => 60 + idx * 20);
		const yLines = Array.from({ length: 42 }, (_, idx) => 600 - idx * 10);
		const labelCells = [
			[0, 0],
			[5, 3],
			[10, 6],
			[15, 9],
			[20, 12],
			[25, 15],
			[30, 18],
			[40, 24],
		] as const;
		const textBoxes = labelCells.map(([row, col], idx) => {
			const cx = (xLines[col] + xLines[col + 1]) / 2;
			const cy = (yLines[row] + yLines[row + 1]) / 2;
			return textBox(`room-${idx}`, `Room ${idx + 1}`, cx, cy);
		});

		const result = resolveTableGrids(1, textBoxes, gridSegments(xLines, yLines));

		expect(result.grids).toEqual([]);
		expect(result.consumedIds).toEqual([]);
	});

	it("still resolves a compact filled grid as a normal table", () => {
		const xLines = [100, 180, 260];
		const yLines = [220, 180, 140];
		const textBoxes = [
			textBox("name-heading", "Name", 140, 200),
			textBox("qty-heading", "Qty", 220, 200),
			textBox("wire-row", "Wire", 140, 160),
			textBox("qty-row", "12", 220, 160),
		];

		const result = resolveTableGrids(1, textBoxes, gridSegments(xLines, yLines));

		expect(result.consumedIds).toEqual(["name-heading", "qty-heading", "wire-row", "qty-row"]);
		expect(result.grids).toHaveLength(1);
		expect(result.grids[0]).toMatchObject({ rows: 2, cols: 2, isBorderless: false });
		expect(result.grids[0]?.cells.map(cell => [cell.row, cell.col, cell.text])).toEqual([
			[0, 0, "Name"],
			[0, 1, "Qty"],
			[1, 0, "Wire"],
			[1, 1, "12"],
		]);
	});
});
