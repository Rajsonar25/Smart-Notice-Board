import { redirect } from "next/navigation";
import DisplayView from "../display/DisplayView";

const DEFAULT_YEAR = 2;

export default function BoardDisplayPage({ params }) {
	const boardId = typeof params?.boardId === "string" ? params.boardId : "main-board";

	if (boardId !== "main-board") {
		redirect(`/y/${DEFAULT_YEAR}/${boardId}`);
	}

	return <DisplayView />;
}
