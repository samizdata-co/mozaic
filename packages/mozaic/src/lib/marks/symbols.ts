/** A shape for `Waffle`'s `symbol`: SVG path data drawn in a `width` × `height` box. */
export interface WaffleSymbol {
	path: string;
	width: number;
	height: number;
}

/** Ready-made shapes for `Waffle`'s `symbol`, for unit charts of people (isotype). */
export const symbols = {
	/** A standing person: head, body and legs. */
	person: {
		width: 10,
		height: 22,
		path: 'M2.2 2.8a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0ZM0.5 8.8Q0.5 6.3 3 6.3H7Q9.5 6.3 9.5 8.8V14.2H0.5ZM1.8 13.8H4.6V22H1.8ZM5.4 13.8H8.2V22H5.4Z'
	}
} satisfies Record<string, WaffleSymbol>;
