// A class on the page and the rules of web.module.css, by Pi's own mark on an answer's text.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	pageHold(self, AnswerLook);
});

function AnswerLook() {
	useLayoutEffect(() => {
		const { classList } = document.documentElement;
		classList.add(styles.look);
		return () => classList.remove(styles.look);
	}, []);
	return null;
}
