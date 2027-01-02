// A favourite's star, which Pi's own set lacks: "star" of Google's Material Symbols (Apache-2.0), as Pi draws its own.

const OUTSIDE = "m243-144 63-266L96-589l276-24 108-251 108 252 276 23-210 179 63 266-237-141-237 141Z";
const INSIDE = "M352-293l128-76 129 76-34-144 111-95-147-13-59-137-59 137-147 13 112 95-34 144Z";

export function StarIcon({ full }: { readonly full: boolean }) {
	return (
		<svg aria-hidden="true" fill="currentColor" focusable="false" viewBox="0 -960 960 960">
			<path d={full ? OUTSIDE : `${OUTSIDE}${INSIDE}`} fillRule="evenodd" />
		</svg>
	);
}
